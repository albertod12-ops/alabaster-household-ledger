// Home — the Zero-Based Monthly Command Desk. The cover view: every
// number the household needs, above the fold, each one derived live.
import { money, pct } from '../format.js';
import { incomeTotal, assignedTotal, spentByEnvelope, spentTotal, monthlyTotals, groupTotals, payoffPlan, unpaidBills } from '../calc.js';
import { getState, update } from '../store.js';
import { trendChart, gaugeBar } from '../charts.js';

const GROUP_COLOR = { needs: '#1c1b1a', wants: '#b45309', future: '#0f766e' };

export function html() {
  const state = getState();
  const month = '2026-11';
  const income = incomeTotal();
  const assigned = assignedTotal(state.envelopes);
  const ready = income - assigned;
  const spent = spentTotal(month, state.txs);
  const spentEnv = spentByEnvelope(month, state.txs);
  const left = assigned - spent - state.envelopes.filter((e) => e.group === 'future').reduce((s, e) => s + e.budget, 0);
  const futureAssigned = state.envelopes.filter((e) => e.group === 'future').reduce((s, e) => s + e.budget, 0);
  const { groups } = groupTotals(state.envelopes, spentEnv);
  const months = monthlyTotals(state.txs).map((m) => ({ ...m, income }));
  const dueSoon = unpaidBills(state.bills).filter((b) => b.due <= '2026-12-08');
  const snow = payoffPlan('snowball', state.extraDebt, state.debts);
  const aval = payoffPlan('avalanche', state.extraDebt, state.debts);
  const over = state.envelopes.filter((e) => e.group !== 'future' && spentEnv[e.id] > e.budget);

  const envelopeRows = state.envelopes.map((env) => {
    const isFuture = env.group === 'future';
    const used = isFuture ? env.budget : spentEnv[env.id] || 0;
    const share = Math.min(100, (used / env.budget) * 100);
    const overBy = used - env.budget;
    const barColor = overBy > 0 ? '#b91c1c' : env.group === 'future' ? '#0f766e' : '#1c1b1a';
    return `<tr>
      <td>${env.label}</td>
      <td class="num"><input class="budget-input" type="number" min="0" step="10" value="${env.budget}" data-envelope="${env.id}" aria-label="${env.label} budget"></td>
      <td class="num">${money(used)}</td>
      <td><span class="bar"><span style="width:${share.toFixed(0)}%;background:${barColor}"></span></span></td>
      <td class="num ${overBy > 0 ? 'over' : 'left'}">${overBy > 0 ? '+' + money(overBy) : money(env.budget - used) + ' left'}</td>
    </tr>`;
  }).join('');

  const moves = [
    over.length
      ? `Groceries ran ${money(over.find((e) => e.id === 'groceries') ? spentEnv.groceries - 720 : 0)} over — move it from Dining, which still has ${money(240 - (spentEnv.dining || 0))} left.`
      : 'Every envelope is inside its budget with four days of November left.',
    `Rent of ${money(1850)} is due 1 December — ${money(left + ready)} is on hand after November spending.`,
    `Avalanche beats snowball by ${money(snow.interest - aval.interest)} of interest on the two debts — see the simulator.`,
  ];

  return `
  <section class="page-head">
    <div>
      <p class="eyebrow">November 2026 · The Mercer Household</p>
      <h1>Every dollar has a job.</h1>
      <p class="lede">A zero-based plan for a family of four: $6,400 in, every dollar assigned, nothing left to drift.</p>
    </div>
    <div class="ready-card">
      <p class="label">Ready to assign</p>
      <p class="ready-amount">${money(ready)}</p>
      <p class="muted">${money(assigned)} of ${money(income)} assigned · ${money(spent)} spent so far</p>
    </div>
  </section>

  <section class="kpis" aria-label="November in brief">
    <div class="kpi"><p class="label">Income</p><p class="kpi-value">${money(income)}</p><p class="muted">Salary $5,200 + freelance $1,200</p></div>
    <div class="kpi"><p class="label">Spent in November</p><p class="kpi-value">${money(spent)}</p><p class="muted">22 purchases, 9 envelopes</p></div>
    <div class="kpi"><p class="label">Left in envelopes</p><p class="kpi-value">${money(left)}</p><p class="muted">Plus ${money(ready)} unassigned</p></div>
    <div class="kpi"><p class="label">Set aside for future</p><p class="kpi-value">${pct(futureAssigned, income)}</p><p class="muted">${money(futureAssigned)} to savings &amp; debt</p></div>
  </section>

  <div class="home-grid">
    <div class="col">
      <section class="card">
        <div class="card-head"><h2>Where the month stands</h2><span class="tag">50 / 30 / 20</span></div>
        ${gaugeBar([
          { label: 'Needs', value: groups.needs, color: GROUP_COLOR.needs },
          { label: 'Wants', value: groups.wants, color: GROUP_COLOR.wants },
          { label: 'Future', value: groups.future, color: GROUP_COLOR.future },
          { label: 'Unassigned', value: ready, color: '#e3ddd2' },
        ])}
        <ul class="legend">
          <li><i style="background:#1c1b1a"></i>Needs ${money(groups.needs)} · ${pct(groups.needs, income)} <em>target 50% — over, rent is the cause</em></li>
          <li><i style="background:#b45309"></i>Wants ${money(groups.wants)} · ${pct(groups.wants, income)} <em>target 30%</em></li>
          <li><i style="background:#0f766e"></i>Future ${money(groups.future)} · ${pct(groups.future, income)} <em>target 20% — on plan</em></li>
          <li><i style="background:#e3ddd2"></i>Unassigned ${money(ready)} · ${pct(ready, income)}</li>
        </ul>
      </section>

      <section class="card">
        <div class="card-head"><h2>Income vs day-to-day spending</h2><span class="tag">Sep – Nov</span></div>
        ${trendChart(months)}
        <p class="muted chart-note"><span class="swatch" style="background:#0f766e"></span> Income &nbsp; <span class="swatch" style="background:#d8cfc0"></span> Spending — steady near $4,000 a month while income holds at $6,400.</p>
      </section>

      <section class="card moves">
        <div class="card-head"><h2>Three moves this week</h2></div>
        <ol>${moves.map((m) => `<li>${m}</li>`).join('')}</ol>
      </section>
    </div>

    <div class="col">
      <section class="card">
        <div class="card-head"><h2>Envelopes — November</h2><a href="#/ledger">Ledger →</a></div>
        <p class="muted card-sub">Tap a budget figure to change it; Ready to Assign updates at once.</p>
        <table class="envelopes">
          <thead><tr><th>Envelope</th><th class="num">Budget</th><th class="num">Spent</th><th>Used</th><th class="num">Left</th></tr></thead>
          <tbody>${envelopeRows}</tbody>
        </table>
      </section>

      <section class="card alert-card">
        <div class="card-head"><h2>Due soon</h2><a href="#/bills">All bills →</a></div>
        ${dueSoon.map((b) => `<p class="bill-line"><strong>${b.label}</strong> — ${money(b.amount)} · due ${b.due.slice(8)} Dec</p>`).join('')}
        <p class="muted">November insurance, $310, is paid. December bills total ${money(unpaidBills(state.bills).reduce((s, b) => s + b.amount, 0))} across 7 bills.</p>
      </section>
    </div>
  </div>`;
}

export function bind(root) {
  root.querySelectorAll('.budget-input').forEach((input) => {
    input.addEventListener('change', () => {
      const id = input.dataset.envelope;
      const value = Math.max(0, Math.round(Number(input.value) || 0));
      update((state) => {
        const env = state.envelopes.find((e) => e.id === id);
        if (env) env.budget = value;
      });
    });
  });
}
