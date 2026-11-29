// Alabaster seed check: re-adds every figure from app/data.js through
// app/calc.js and fails (exit 1) on the first mismatch. Run: node check.mjs
import {
  incomeTotal, assignedTotal, spentTotal, spentByEnvelope, monthlyTotals,
  billsTotal, payoffPlan, stressRunway,
} from './app/calc.js';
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
if (!(aval.interest < snow.interest)) failures.push('avalanche must beat snowball on interest');
if (!(snow.months < minOnly.months && aval.months < minOnly.months)) failures.push('extra payment must shorten both plans');
if (!(minOnly.months > 0 && snow.months > 0 && aval.months > 0)) failures.push('payoff plans must take months');

const stress = stressRunway({ incomeShock: 0.2, inflation: 0.08, oneOff: 1500 });
console.log(`ok   stress default: income $${stress.income.toFixed(0)}, spending $${stress.spending.toFixed(0)}, net $${stress.net.toFixed(0)}, runway ${stress.months === Infinity ? '12+' : stress.months.toFixed(1)} months`);
if (!(stress.months > 0 && stress.months < 12)) failures.push('default stress runway must be a finite number of months');
const calm = stressRunway({ incomeShock: 0, inflation: 0, oneOff: 0 });
if (calm.verdict !== 'growing') failures.push('no shock must leave the fund growing');

if (failures.length) {
  console.error(`\nseedCheck FAILED: ${failures.join('; ')}`);
  process.exit(1);
}
console.log('\nseedCheck: all checks passed.');
