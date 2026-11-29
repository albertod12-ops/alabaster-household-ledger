// Sinking funds & debt payoff — the two long games side by side.
// The simulator runs a true monthly amortisation for minimum-only,
// snowball and avalanche, and the slider re-runs it live.
import { money, pct } from '../format.js';
import { getState, update } from '../store.js';
import { payoffPlan, payoffCurve } from '../calc.js';
import { payoffChart, bindChartTips } from '../charts.js';

export function html() {
  const state = getState();
  const extra = state.extraDebt;
  const minOnly = payoffPlan('minimum', 0, state.debts);
  const snow = payoffPlan('snowball', extra, state.debts);
  const aval = payoffPlan('avalanche', extra, state.debts);
  const curve = payoffCurve(extra, state.debts);
  const winner = aval.interest <= snow.interest ? 'Avalanche' : 'Snowball';
  const saving = Math.max(snow.interest, aval.interest) - Math.min(snow.interest, aval.interest);

  const fundCards = state.funds.map((fund) => {
    const share = Math.min(100, (fund.saved / fund.goal) * 100);
    const monthsLeft = Math.ceil((fund.goal - fund.saved) / fund.add);
    return `<div class="fund-card">
      <div class="card-head"><h3>${fund.label}</h3><span class="tag">${pct(fund.saved, fund.goal)}</span></div>
      <p class="fund-amount">${money(fund.saved)} <span class="muted">of ${money(fund.goal)}</span></p>
      <span class="bar"><span style="width:${share.toFixed(0)}%;background:#0f766e"></span></span>
      <p class="muted">${money(fund.add)} a month · ${monthsLeft} months to full at this pace</p>
      <button class="btn-small" data-fund="${fund.id}" data-amount="100">+ Add $100</button>
    </div>`;
  }).join('');

  const debtRows = state.debts.map((debt) => `<tr>
    <td>${debt.label}</td>
    <td class="num">${money(debt.balance)}</td>
    <td class="num">${(debt.apr * 100).toFixed(1)}%</td>
    <td class="num">${money(debt.min)} / mo</td>
  </tr>`).join('');

  const planRow = (name, plan, highlight) => `<tr class="${highlight ? 'winner-row' : ''}">
    <td><strong>${name}</strong>${highlight ? ' ★ best' : ''}</td>
    <td class="num">${plan.months} months</td>
    <td class="num">${money(plan.interest)} interest</td>
  </tr>`;

  return `
  <section class="page-head">
    <div>
      <p class="eyebrow">Funds &amp; debt · November 2026</p>
      <h1>Save for the known, kill the costly.</h1>
      <p class="lede">Four sinking funds hold ${money(state.funds.reduce((s, f) => s + f.saved, 0))} for jobs already named. Two debts owe $8,250 — and the order you attack them in is worth real money.</p>
    </div>
  </section>

  <section class="funds-grid">${fundCards}</section>

  <div class="two-col">
    <section class="card">
      <div class="card-head"><h2>The two debts</h2><span class="tag">Total owed ${money(8250)}</span></div>
      <table class="ledger">
        <thead><tr><th>Debt</th><th class="num">Balance</th><th class="num">APR</th><th class="num">Minimum</th></tr></thead>
        <tbody>${debtRows}</tbody>
      </table>
      <label class="slider-label">Extra payment each month: <strong>${money(extra)}</strong>
        <input id="extra-slider" type="range" min="0" max="800" step="50" value="${extra}">
      </label>
      <p class="muted">Minimums alone are $245 a month. The slider adds up to $800 on top, paid to one debt at a time.</p>
      <table class="ledger plan-table">
        <thead><tr><th>Plan</th><th class="num">Debt-free in</th><th class="num">Interest paid</th></tr></thead>
        <tbody>
          ${planRow('Minimums only', minOnly, false)}
          ${planRow('Snowball — smallest first', snow, winner === 'Snowball')}
          ${planRow('Avalanche — dearest first', aval, winner === 'Avalanche')}
        </tbody>
      </table>
      <p class="verdict"><strong>${winner} wins here by ${money(saving)}.</strong> The store card is small but cheap; the credit card is big and dear at 24.9% — attacking the dear one first saves the most, even though it takes longer to feel like progress.</p>
    </section>

    <section class="card">
      <div class="card-head"><h2>Balance over time</h2></div>
      ${payoffChart(curve, `Save ${money(saving)} · Debt-free mo ${Math.min(snow.months, aval.months)}`)}
      <p class="muted chart-note"><span class="swatch" style="background:#b45309"></span> Snowball &nbsp; <span class="swatch" style="background:#0f766e"></span> Avalanche — both with ${money(extra)} extra a month. Hover or tap the curve to compare both plans month by month.</p>
      <p class="muted">With minimums only, the same debts take ${minOnly.months} months and cost ${money(minOnly.interest)} in interest. The extra ${money(extra)} a month is the difference between ${minOnly.months} months and ${Math.min(snow.months, aval.months)}.</p>
    </section>
  </div>`;
}

export function bind(root) {
  root.querySelector('#extra-slider').addEventListener('input', (event) => {
    const value = Number(event.target.value);
    update((state) => { state.extraDebt = value; });
  });
  bindChartTips(root, '.payoff-slice', 'payoff-tip', (el) => [
    `Month ${el.dataset.month}`,
    `Snowball ${money(Number(el.dataset.snow))}`,
    `Avalanche ${money(Number(el.dataset.aval))}`,
  ]);
  root.querySelectorAll('[data-fund]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = button.dataset.fund;
      const amount = Number(button.dataset.amount);
      update((state) => {
        const fund = state.funds.find((f) => f.id === id);
        if (fund) fund.saved += amount;
      });
    });
  });
}
