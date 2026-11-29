// Alabaster seed check: re-adds every figure from app/data.js through
// app/calc.js and fails (exit 1) on the first mismatch. Run: node check.mjs
import {
  incomeTotal, assignedTotal, spentTotal, spentByEnvelope, monthlyTotals,
  billsTotal, payoffPlan, stressRunway, stressWithRescue,
} from './app/calc.js';
import { payoffChart } from './app/charts.js';
import { ENVELOPES, BILLS, FUNDS, DEBTS } from './app/data.js';

const failures = [];
function check(name, actual, expected) {
  const ok = Math.abs(actual - expected) < 0.005;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${actual} (expected ${expected})`);
  if (!ok) failures.push(name);
}

check('income total', incomeTotal(), 6400);
check('assigned total', assignedTotal(ENVELOPES), 5860);
check('ready to assign', incomeTotal() - assignedTotal(ENVELOPES), 540);
check('needs assigned', ENVELOPES.filter((e) => e.group === 'needs').reduce((s, e) => s + e.budget, 0), 3960);
check('wants assigned', ENVELOPES.filter((e) => e.group === 'wants').reduce((s, e) => s + e.budget, 0), 500);
check('future assigned', ENVELOPES.filter((e) => e.group === 'future').reduce((s, e) => s + e.budget, 0), 1400);
check('November spending', spentTotal('2026-11'), 4195.2);
check('October spending', spentTotal('2026-10'), 4113.25);
check('September spending', spentTotal('2026-09'), 3986.9);
const nov = spentByEnvelope('2026-11');
check('November groceries', nov.groceries, 748.05);
check('November housing', nov.housing, 1850);
check('November utilities', nov.utilities, 262.5);
check('November transport', nov.transport, 278.4);
const oct = spentByEnvelope('2026-10');
check('October groceries', oct.groceries, 706.2);
check('October housing', oct.housing, 1850);
check('October transport', oct.transport, 243.1);
check('October dining', oct.dining, 138.75);
const sep = spentByEnvelope('2026-09');
check('September groceries', sep.groceries, 578.65);
check('September utilities', sep.utilities, 274.8);
check('September transport', sep.transport, 241.3);
check('September dining', sep.dining, 96.4);
check('September housing', sep.housing, 1850);
// Left in envelopes per month: assigned minus that month's spending, minus
// the $1,400 future allocation — the number the Command Desk KPI shows.
check('November left in envelopes', assignedTotal(ENVELOPES) - spentTotal('2026-11') - 1400, 264.8);
check('October left in envelopes', assignedTotal(ENVELOPES) - spentTotal('2026-10') - 1400, 346.75);
check('September left in envelopes', assignedTotal(ENVELOPES) - spentTotal('2026-09') - 1400, 473.1);
check('average monthly spending', Math.round(monthlyTotals().reduce((s, m) => s + m.spent, 0) / 3 * 100) / 100, 4098.45);
const months = monthlyTotals();
check('three months of data', months.length, 3);
check('December bills total', billsTotal(BILLS), 2614);
check('funds saved total', FUNDS.reduce((s, f) => s + f.saved, 0), 13500);
check('debts owed total', DEBTS.reduce((s, d) => s + d.balance, 0), 8250);

// The browser stores transactions as objects, not seed arrays — the same
// totals must come out of the stored shape, or the site renders nothing.
import { TRANSACTIONS as SEED_TXS } from './app/data.js';
const storedTxs = SEED_TXS.map(([date, env, note, amount]) => ({ date, env, note, amount }));
check('November spending (stored shape)', spentTotal('2026-11', storedTxs), 4195.2);
check('October spending (stored shape)', spentTotal('2026-10', storedTxs), 4113.25);
check('three months (stored shape)', monthlyTotals(storedTxs).length, 3);

const minOnly = payoffPlan('minimum', 0);
const snow = payoffPlan('snowball', 400);
const aval = payoffPlan('avalanche', 400);
console.log(`ok   payoff: minimum ${minOnly.months}mo / $${minOnly.interest}; snowball ${snow.months}mo / $${snow.interest}; avalanche ${aval.months}mo / $${aval.interest}`);
// Round 4, fix 1: ONE debt simulation for every tab — minimums-only must
// be the same months and interest the Stress Test pauses to, exactly.
const paused0 = payoffPlan('avalanche', 0);
const snow0 = payoffPlan('snowball', 0);
check('minimum-only months = paused avalanche months', minOnly.months, 59);
check('minimum-only interest', minOnly.interest, 5141.8);
check('minimum-only interest = avalanche(0)', minOnly.interest, paused0.interest);
check('minimum-only interest = snowball(0)', minOnly.interest, snow0.interest);
// Round 4, fix 2: giving the last $540 a job — emergency envelope budget
// 400 -> 940 and emergency fund saved 8,400 -> 8,940. The Stress Test
// must then read future $1,940, net -$1,636.80, reserve $7,440, runway
// ~4.5 months (7,440 / 1,636.80), and the funds total $14,040.
const movedEnvs = ENVELOPES.map((e) => (e.id === 'emergency' ? { ...e, budget: e.budget + 540 } : e));
const movedFunds = FUNDS.map((f) => (f.id === 'emergency' ? { ...f, saved: f.saved + 540 } : f));
check('move #2: assigned after giving $540 a job', assignedTotal(movedEnvs), 6400);
check('move #2: ready after giving $540 a job', incomeTotal() - assignedTotal(movedEnvs), 0);
check('move #2: funds total after giving $540 a job', movedFunds.reduce((s, f) => s + f.saved, 0), 14040);
const moved = stressRunway({ incomeShock: 0.2, inflation: 0.08, oneOff: 1500 }, movedEnvs, 0, movedFunds);
check('move #2: stress future term', moved.future, 1940);
check('move #2: stress net', moved.net, -1636.8);
check('move #2: stress reserve', moved.reserve, 7440);
console.log(`ok   move #2: stress runway after giving $540 a job: ${moved.months.toFixed(1)} months (expected ~4.5)`);
if (!(Math.abs(moved.months - 4.5) < 0.05)) failures.push('move #2 stress runway must be ~4.5 months');
if (!(aval.interest < snow.interest)) failures.push('avalanche must beat snowball on interest');
if (!(snow.months < minOnly.months && aval.months < minOnly.months)) failures.push('extra payment must shorten both plans');
if (!(minOnly.months > 0 && snow.months > 0 && aval.months > 0)) failures.push('payoff plans must take months');

const stress = stressRunway({ incomeShock: 0.2, inflation: 0.08, oneOff: 1500 });
console.log(`ok   stress default: income $${stress.income.toFixed(0)}, spending $${stress.spending.toFixed(0)}, net $${stress.net.toFixed(0)}, runway ${stress.months === Infinity ? '12+' : stress.months.toFixed(1)} months`);
if (!(stress.months > 0 && stress.months < 12)) failures.push('default stress runway must be a finite number of months');
const calm = stressRunway({ incomeShock: 0, inflation: 0, oneOff: 0 });
if (calm.verdict !== 'growing') failures.push('no shock must leave the fund growing');

// 1-click scenarios (the Stress Test buttons set these exact values).
const freelance = stressRunway({ incomeShock: 1200 / 6400, inflation: 0.05, oneOff: 500, rentUp: 0 });
console.log(`ok   scenario freelance loss: net $${freelance.net.toFixed(0)}, runway ${freelance.months.toFixed(1)} months`);
if (!(Math.abs(freelance.months - 8.9) < 0.05)) failures.push('freelance scenario runway must be 8.9 months');
if (!(freelance.net < 0)) failures.push('freelance scenario must leave a monthly shortfall');
const rent = stressRunway({ incomeShock: 0, inflation: 0.05, oneOff: 1000, rentUp: 250 });
console.log(`ok   scenario rent rise: net $${rent.net.toFixed(0)}, verdict ${rent.verdict}`);
if (!(rent.verdict === 'growing')) failures.push('rent scenario must still leave the fund growing (net +$67)');
if (!(Math.abs(rent.net - 67) < 0.005)) failures.push('rent scenario net must be +$67');
const emergency = stressRunway({ incomeShock: 0.2, inflation: 0.08, oneOff: 3000 });
console.log(`ok   scenario emergency: net $${emergency.net.toFixed(0)}, runway ${emergency.months.toFixed(1)} months`);
if (!(Math.abs(emergency.months - 4.9) < 0.05)) failures.push('emergency scenario runway must be 4.9 months');
if (!(emergency.verdict === 'tight')) failures.push('emergency scenario verdict must be tight');
// Cutting dining + fun ($380/mo) must buy runway in the planning case.
const cutEnvs = ENVELOPES.map((e) => (e.id === 'dining' || e.id === 'fun' ? { ...e, budget: 0 } : e));
const cut = stressRunway({ incomeShock: 0.2, inflation: 0.08, oneOff: 1500 }, cutEnvs);
if (!(cut.months > stress.months)) failures.push('cutting dining + fun must lengthen the runway');
console.log(`ok   planning case with dining+fun cut: runway ${cut.months.toFixed(1)} months (base ${stress.months.toFixed(1)})`);
// Pausing the extra debt payment must cost months and interest.
const paid = payoffPlan('avalanche', 400);
const paused = payoffPlan('avalanche', 0);
if (!(paused.months === 59 && Math.abs(paused.interest - 5141.8) < 0.005)) failures.push('paused avalanche must be 59 months / $5,141.80');
if (!(paid.months === 16 && Math.abs(paid.interest - 1173.52) < 0.005)) failures.push('avalanche with $400 extra must be 16 months / $1,173.52');

// The gap must add up in the open: income - spending - future = net.
// Planning case: $5,120 - $4,816.80 - $1,400 = -$1,096.80.
const gap = stressRunway({ incomeShock: 0.2, inflation: 0.08, oneOff: 1500 });
check('planning gap future term', gap.future, 1400);
check('planning gap net', gap.net, -1096.8);
if (!(Math.abs(gap.income - gap.spending - gap.future - gap.net) < 0.005)) failures.push('gap must equal income - spending - future');
// Rescue toggles, planning case (reserve after the one-off: $6,900).
const rPause = stressWithRescue({ incomeShock: 0.2, inflation: 0.08, oneOff: 1500 }, ENVELOPES, { pauseExtra: true });
check('rescue pause extra: future', rPause.future, 1000);
check('rescue pause extra: net', rPause.net, -696.8);
console.log(`ok   rescue pause extra: runway ${rPause.months.toFixed(1)} months (expected 9.9)`);
if (!(Math.abs(rPause.months - 9.9) < 0.05)) failures.push('rescue pause extra runway must be 9.9 months');
const rCut = stressWithRescue({ incomeShock: 0.2, inflation: 0.08, oneOff: 1500 }, ENVELOPES, { cutDiningFun: true });
check('rescue cut dining+fun: spending', rCut.spending, 4406.4);
check('rescue cut dining+fun: net', rCut.net, -686.4);
console.log(`ok   rescue cut dining+fun: runway ${rCut.months.toFixed(1)} months (expected 10.1)`);
if (!(Math.abs(rCut.months - 10.1) < 0.05)) failures.push('rescue cut dining+fun runway must be 10.1 months');
const rSink = stressWithRescue({ incomeShock: 0.2, inflation: 0.08, oneOff: 1500 }, ENVELOPES, { pauseSinking: true });
check('rescue pause sinking: future', rSink.future, 1040);
check('rescue pause sinking: net', rSink.net, -736.8);
console.log(`ok   rescue pause sinking: runway ${rSink.months.toFixed(1)} months (expected 9.4)`);
if (!(Math.abs(rSink.months - 9.4) < 0.05)) failures.push('rescue pause sinking runway must be 9.4 months');
const rAll = stressWithRescue({ incomeShock: 0.2, inflation: 0.08, oneOff: 1500 }, ENVELOPES, { pauseExtra: true, cutDiningFun: true, pauseSinking: true });
check('rescue all three: net', rAll.net, 73.6);
if (!(rAll.verdict === 'growing')) failures.push('all three rescue steps must leave the fund growing');
// Payoff chart: Y tops at $9,000 and the Month-0 label sits at the start.
import { payoffCurve } from './app/calc.js';
const curveSvg = payoffChart(payoffCurve(400), 'Save $265.60 · Debt-free mo 16');
if (!curveSvg.includes('$9,000')) failures.push('payoff chart Y axis must top at $9,000');
if (!curveSvg.includes('Month 0 · $8,250 owed')) failures.push('payoff chart must label Month 0 · $8,250 owed');
if (!curveSvg.includes('payoff-start-dot')) failures.push('payoff chart must mark the curve start with a dot');
console.log('ok   payoff chart: Y $9,000, Month-0 label with dot marker');
// Round 4, fix 3: the Month-0 label baseline sits 4 px ABOVE the curve
// start dot — its descenders must clear the line, not touch it.
const labelY = Number((curveSvg.match(/<text x="56" y="([\d.]+)"[^>]*>Month 0/) || [])[1]);
const dotCy = Number((curveSvg.match(/payoff-start-dot" cx="[\d.]+" cy="([\d.]+)"/) || [])[1]);
console.log(`ok   payoff label: text baseline y=${labelY}, curve-start dot cy=${dotCy}`);
if (!(labelY < dotCy - 2)) failures.push('payoff Month-0 label must sit above the curve start dot');

if (failures.length) {
  console.error(`\nseedCheck FAILED: ${failures.join('; ')}`);
  process.exit(1);
}
console.log('\nseedCheck: all checks passed.');
