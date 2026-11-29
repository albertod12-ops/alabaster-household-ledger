// Pure arithmetic for Alabaster. No DOM, no storage here, so the seed
// check can import this file in Node and prove every displayed total.
// All money is dollars; months are 'YYYY-MM' strings.

import { ENVELOPES, TRANSACTIONS, INCOME, BILLS, FUNDS, DEBTS } from './data.js';

export function incomeTotal() {
  return INCOME.reduce((sum, line) => sum + line.amount, 0);
}

export function assignedTotal(envelopes) {
  return envelopes.reduce((sum, env) => sum + env.budget, 0);
}

// Transactions arrive as seed arrays [date, envelope, note, amount] and as
// stored objects {date, env, note, amount} — read both shapes the same way.
function txParts(tx) {
  if (Array.isArray(tx)) return [tx[0], tx[1], tx[3]];
  return [tx.date, tx.env, tx.amount];
}

export function spentByEnvelope(month, txs = TRANSACTIONS) {
  const spent = {};
  for (const env of ENVELOPES) spent[env.id] = 0;
  for (const tx of txs) {
    const [date, envId, amount] = txParts(tx);
    if (date.startsWith(month) && envId in spent) spent[envId] += amount;
  }
  return spent;
}

export function spentTotal(month, txs = TRANSACTIONS) {
  return Object.values(spentByEnvelope(month, txs)).reduce((a, b) => a + b, 0);
}

export function monthlyTotals(txs = TRANSACTIONS) {
  const months = [...new Set(txs.map((tx) => txParts(tx)[0].slice(0, 7)))].sort();
  return months.map((month) => ({ month, spent: spentTotal(month, txs) }));
}

export function groupTotals(envelopes, spent) {
  const groups = { needs: 0, wants: 0, future: 0 };
  for (const env of envelopes) groups[env.group] += env.budget;
  const spentGroups = { needs: 0, wants: 0, future: 0 };
  for (const env of envelopes) {
    if (env.group === 'future') spentGroups.future += env.budget;
    else spentGroups[env.group] += spent[env.id] || 0;
  }
  return { groups, spentGroups };
}

export function unpaidBills(bills = BILLS) {
  return bills.filter((bill) => !bill.paid);
}

export function billsTotal(bills = BILLS) {
  return bills.reduce((sum, bill) => sum + bill.amount, 0);
}

// True amortisation: each month interest accrues on every balance, the
// minimum is paid on every debt, and the extra payment (plus any minimum
// freed by a cleared debt) goes to the chosen target first. The freed
// minimum rolls into the remaining debt for EVERY strategy — including
// 'minimum' — because the household keeps paying the same $245 a month
// until every debt is gone; letting a freed minimum vanish would make
// "minimums only" a different, cheaper-payment simulation than the one the
// Stress Test pauses to. One function, one answer: minimums-only interest
// is identical on the Funds page and the Stress Test. Returns the months
// to clear all debts and the total interest paid.
export function payoffPlan(strategy, extraPerMonth, debts = DEBTS) {
  const balances = debts.map((d) => ({ ...d, balance: d.balance }));
  const order = (list) => {
    if (strategy === 'snowball') return [...list].sort((a, b) => a.balance - b.balance);
    if (strategy === 'avalanche') return [...list].sort((a, b) => b.apr - a.apr);
    return list; // 'minimum': no extra, order does not matter
  };
  let months = 0;
  let interest = 0;
  let guard = 0;
  while (balances.some((d) => d.balance > 0.005) && guard < 600) {
    guard++;
    months++;
    for (const debt of balances) {
      if (debt.balance <= 0) continue;
      const monthInterest = (debt.balance * debt.apr) / 12;
      debt.balance += monthInterest;
      interest += monthInterest;
    }
    let pool = extraPerMonth;
    for (const debt of order(balances)) {
      if (debt.balance <= 0) continue;
      const pay = Math.min(debt.balance, debt.min);
      debt.balance -= pay;
      if (debt.balance <= 0) pool += debt.min; // freed minimum joins the pool
    }
    // The pool — extra payment plus any freed minimum — is always paid
    // toward the target, for every strategy. (For 'minimum' the pool is
    // zero until the first debt clears, so this only changes what happens
    // after a clearance: the freed minimum keeps working, as it should.)
    for (const debt of order(balances)) {
      if (pool <= 0) break;
      if (debt.balance <= 0) continue;
      const pay = Math.min(debt.balance, pool);
      debt.balance -= pay;
      pool -= pay;
    }
    if (balances.every((d) => d.balance <= 0.005)) break;
  }
  return { months, interest: Math.round(interest * 100) / 100 };
}

// Balance over time for the payoff chart: one point per month per strategy.
export function payoffCurve(extraPerMonth, debts = DEBTS) {
  const run = (strategy) => {
    const balances = debts.map((d) => ({ ...d, balance: d.balance }));
    const order = (list) => {
      if (strategy === 'snowball') return [...list].sort((a, b) => a.balance - b.balance);
      return [...list].sort((a, b) => b.apr - a.apr);
    };
    const points = [{ month: 0, total: balances.reduce((s, d) => s + d.balance, 0) }];
    let guard = 0;
    while (balances.some((d) => d.balance > 0.005) && guard < 600) {
      guard++;
      for (const debt of balances) {
        if (debt.balance > 0) debt.balance += (debt.balance * debt.apr) / 12;
      }
      let pool = extraPerMonth;
      for (const debt of balances) {
        if (debt.balance <= 0) continue;
        const pay = Math.min(debt.balance, debt.min);
        debt.balance -= pay;
        if (debt.balance <= 0) pool += debt.min;
      }
      for (const debt of order(balances)) {
        if (pool <= 0) break;
        if (debt.balance <= 0) continue;
        const pay = Math.min(debt.balance, pool);
        debt.balance -= pay;
        pool -= pay;
      }
      points.push({ month: guard, total: Math.max(0, balances.reduce((s, d) => s + d.balance, 0)) });
    }
    return points;
  };
  const snow = run('snowball');
  const aval = run('avalanche');
  const months = Math.max(snow.length, aval.length);
  return Array.from({ length: months }, (_, i) => ({
    month: i,
    snowball: i < snow.length ? snow[i].total : 0,
    avalanche: i < aval.length ? aval[i].total : 0,
  }));
}

// Stress test. planned = needs+wants assigned; savings = future assigned.
// A shortfall month burns the emergency fund; a surplus month grows it.
// rentUp is an extra fixed monthly cost (e.g. a rent rise) on top of the
// inflation-adjusted plan; oneOff is a single hit to the reserve.
// futureCut is money freed by pausing part of the future allocation
// (extra debt payment, sinking funds): it comes off the future total, so
// the monthly gap reads income - spending - future, with every term shown.
// funds is the live fund list (the store's), so a move that tops the
// emergency fund up — e.g. giving it the last Ready to Assign — raises the
// reserve the runway is computed from, instead of the seed figure.
export function stressRunway({ incomeShock, inflation, oneOff, rentUp = 0 }, envelopes = ENVELOPES, futureCut = 0, funds = FUNDS) {
  const income = incomeTotal() * (1 - incomeShock);
  const planned = envelopes
    .filter((e) => e.group !== 'future')
    .reduce((sum, e) => sum + e.budget, 0);
  const future = envelopes
    .filter((e) => e.group === 'future')
    .reduce((sum, e) => sum + e.budget, 0) - futureCut;
  const spending = planned * (1 + inflation) + rentUp;
  const net = income - spending - future;
  const emergency = funds.find((f) => f.id === 'emergency');
  const reserve = emergency.saved - oneOff;
  if (net >= 0) return { income, spending, future, net, reserve, months: Infinity, verdict: 'growing' };
  const months = reserve > 0 ? reserve / -net : 0;
  return {
    income,
    spending,
    future,
    net,
    reserve,
    months,
    verdict: months >= 6 ? 'comfortable' : months >= 3 ? 'tight' : 'critical',
  };
}

// The rescue toggles on the Stress Test, applied to a shock: cutting
// dining + fun zeroes those two budgets (so inflation-adjusted spending
// falls), pausing the extra debt payment or the sinking funds frees that
// future allocation. Returns the result plus what each toggle freed.
export function stressWithRescue(s, envelopes = ENVELOPES, rescue = {}, funds = FUNDS) {
  const envs = rescue.cutDiningFun
    ? envelopes.map((e) => (e.id === 'dining' || e.id === 'fun' ? { ...e, budget: 0 } : e))
    : envelopes;
  const futureCut = (rescue.pauseExtra ? 400 : 0) + (rescue.pauseSinking ? 360 : 0);
  const result = stressRunway(s, envs, futureCut, funds);
  return { ...result, futureCut, freed: futureCut + (rescue.cutDiningFun ? 380 : 0) };
}
