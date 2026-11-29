// Home — the Zero-Based Monthly Command Desk. The cover view: every
// number the household needs, above the fold, each one derived live.
import { money, pct } from '../format.js';
import { incomeTotal, assignedTotal, spentByEnvelope, spentTotal, monthlyTotals, groupTotals, payoffPlan, unpaidBills } from '../calc.js';
import { getState, update } from '../store.js';
import { trendChart, gaugeBar, bindChartTips } from '../charts.js';

const GROUP_COLOR = { needs: '#1c1b1a', wants: '#b45309', future: '#0f766e' };
const MONTH_LABEL = { '2026-09': 'September', '2026-10': 'October', '2026-11': 'November' };
const MONTH_SHORT = { '2026-09': 'Sep', '2026-10': 'Oct', '2026-11': 'Nov' };

// The month the Command Desk is showing. View-local (not stored): every
// reload opens on November, the month the demo is built around.
let viewMonth = '2026-11';

function round2(n) {
  return Math.round(n * 100) / 100;
}

// The next unpaid bill, as one short clause for the due-line under the
// envelopes table — fully derived, so paying a bill on the Bills tab moves
// this line too ("rent $1,850 due 1 Dec" by default; "Electric $142 due
// 8 Dec" once the rent is paid; "all paid" when nothing is left).
function nextBillLine(bills) {
  const unpaid = bills.filter((b) => !b.paid).slice().sort((a, b) => a.due.localeCompare(b.due));
  if (!unpaid.length) return ' — all paid.';
  const next = unpaid[0];
  const name = next.label.split(' — ')[0];
  const day = Number(next.due.slice(8));
  return ` — ${name.charAt(0).toLowerCase() + name.slice(1)} ${money(next.amount)} due ${day} Dec.`;
}

export function html() {
  const state = getState();
  const month = viewMonth;
  const monthLabel = MONTH_LABEL[month];
  const income = incomeTotal();
  const assigned = assignedTotal(state.envelopes);
  const ready = income - assigned;
  const spent = spentTotal(month, state.txs);
  const spentEnv = spentByEnvelope(month, state.txs);
  const monthTxs = state.txs.filter((tx) => tx.date.startsWith(month));
  const monthEnvelopes = new Set(monthTxs.map((tx) => tx.env)).size;
  const left = assigned - spent - state.envelopes.filter((e) => e.group === 'future').reduce((s, e) => s + e.budget, 0);
  const futureAssigned = state.envelopes.filter((e) => e.group === 'future').reduce((s, e) => s + e.budget, 0);
  const { groups } = groupTotals(state.envelopes, spentEnv);
  const months = monthlyTotals(state.txs).map((m) => ({ ...m, income }));
  const snow = payoffPlan('snowball', state.extraDebt, state.debts);
  const aval = payoffPlan('avalanche', state.extraDebt, state.debts);
  const over = state.envelopes.filter((e) => e.group !== 'future' && spentEnv[e.id] > e.budget);
  const applied = state.appliedMoves || [];

  // The subtitle is honest about the Ready to Assign balance: "every
  // dollar assigned" is only true when it really is $0. It stays one
  // line: the heading already says every dollar has a job.
  const lede = ready === 0
    ? `A zero-based plan for a family of four: ${money(income)} in, every dollar assigned.`
    : ready > 0
      ? `A zero-based plan for a family of four: ${money(income)} in, ${money(ready)} still to assign.`
      : `A zero-based plan for a family of four: ${money(income)} in, over-assigned by ${money(-ready)}.`;
  const leftSub = ready === 0
    ? `Future already has its ${money(futureAssigned)} — nothing left unassigned.`
    : `Future already has its ${money(futureAssigned)} · ${money(ready)} still to assign`;

  const envelopeRows = state.envelopes.map((env) => {
    const isFuture = env.group === 'future';
    const used = isFuture ? env.budget : spentEnv[env.id] || 0;
    const share = Math.min(100, (used / env.budget) * 100);
    const overBy = used - env.budget;
    const barColor = overBy > 0 ? '#b91c1c' : env.group === 'future' ? '#0f766e' : '#1c1b1a';
    return `<tr>
      <td>${env.label}</td>
      <td class="num"><span class="budget-wrap" title="Tap to edit this budget"><span class="budget-dollar">$</span><input class="budget-input" type="number" min="0" step="10" value="${env.budget}" data-envelope="${env.id}" aria-label="${env.label} budget"></span></td>
      <td class="num">${money(used)}</td>
      <td><span class="bar"><span style="width:${share.toFixed(0)}%;background:${barColor}"></span></span></td>
      <td class="num ${overBy > 0 ? 'over' : 'left'}">${overBy > 0 ? money(overBy) + ' over' : money(env.budget - used) + ' left'}</td>
    </tr>`;
  }).join('');

  // --- Three moves this week: each one is a real, 1-click action. ---
  // Applied moves are remembered in the store and shown as done; live
  // moves are recomputed from the current state, so an applied move never
  // comes back and a new overspend gets its own Apply button.
  const appliedItems = applied.slice(-3).map((a) => `<li class="move-applied">✓ ${a.note} <span class="tag applied-tag">Applied</span></li>`).join('');
  const liveMoves = [];
  const firstOver = over[0];
  if (firstOver) {
    const overBy = round2(spentEnv[firstOver.id] - firstOver.budget);
    const donors = state.envelopes
      .filter((e) => e.group === 'wants' && e.id !== firstOver.id)
      .map((e) => ({ env: e, left: round2(e.budget - (spentEnv[e.id] || 0)) }))
      .sort((a, b) => b.left - a.left);
    const donor = donors[0];
    const already = applied.some((a) => a.id === 'cover-over' && a.target === firstOver.id);
    if (donor && donor.left > 0 && !already) {
      const amount = Math.min(overBy, donor.left);
      liveMoves.push({
        id: 'cover-over',
        text: `${firstOver.label} ran ${money(overBy)} over — move it from ${donor.env.label}, which still has ${money(donor.left)} left.`,
        amount, target: firstOver.id, donor: donor.env.id,
      });
    }
  }
  // Move #2 is the zero-based move: give the last unassigned dollar a
  // job. The $540 still to assign goes into the emergency fund — the
  // fund's saved balance and the emergency envelope's budget both rise by
  // it, so Ready to Assign lands on $0 and every KPI follows live.
  const emergencyFund = state.funds.find((f) => f.id === 'emergency');
  if (ready > 0 && !applied.some((a) => a.id === 'ready-emergency')) {
    liveMoves.push({
      id: 'ready-emergency',
      text: `Give the last ${money(ready)} a job — move it into the emergency fund (${money(emergencyFund.saved)} of ${money(emergencyFund.goal)}).`,
      amount: ready,
    });
  }
  if (state.extraDebt < 500 && !applied.some((a) => a.id === 'avalanche-extra')) {
    liveMoves.push({
      id: 'avalanche-extra',
      text: `Avalanche beats snowball by ${money(snow.interest - aval.interest)} of interest on the two debts — raise the extra payment to $500 a month to widen the lead.`,
    });
  }
  const liveItems = liveMoves.map((m) => `<li>${m.text} <button class="btn-small move-apply" data-move="${m.id}"${m.target ? ` data-target="${m.target}"` : ''}${m.donor ? ` data-donor="${m.donor}"` : ''}${m.amount !== undefined ? ` data-amount="${m.amount}"` : ''}>Apply</button></li>`).join('');
  const movesList = appliedItems + liveItems || '<li>Every envelope is inside its budget with four days of November left.</li>';

  return `
  <section class="page-head">
    <div>
      <p class="eyebrow">${monthLabel} 2026 · The Mercer Household</p>
      <h1>Every dollar has a job.</h1>
      <p class="lede">${lede}</p>
      <div class="month-switch" role="group" aria-label="Month">
        ${['2026-09', '2026-10', '2026-11'].map((m) => `<button class="btn-small month-btn" data-month="${m}" aria-pressed="${m === month}"><span class="month-long">${MONTH_LABEL[m]} 2026</span><span class="month-short">${MONTH_SHORT[m]} 2026</span></button>`).join('')}
      </div>
    </div>
    <div class="ready-card">
      <p class="label">Ready to assign</p>
      <p class="ready-amount">${money(ready)}</p>
      <p class="muted">${money(assigned)} of ${money(income)} assigned · ${money(spent)} spent so far</p>
    </div>
  </section>

  <section class="kpis" aria-label="${monthLabel} in brief">
    <div class="kpi"><p class="label">Income</p><p class="kpi-value">${money(income)}</p><p class="muted">Salary $5,200 + freelance $1,200</p></div>
    <div class="kpi"><p class="label">Spent in ${monthLabel}</p><p class="kpi-value">${money(spent)}</p><p class="muted">${monthTxs.length} purchases, ${monthEnvelopes} envelopes</p></div>
    <div class="kpi"><p class="label">Left in envelopes</p><p class="kpi-value">${money(left)}</p><p class="muted">${leftSub}</p></div>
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
          <li><i style="background:#0f766e"></i>Future ${money(groups.future)} · ${pct(groups.future, income)} <em>target 20%${(groups.future / income) * 100 > 22 ? ' — ahead of plan' : ' — on plan'}</em></li>
          <li><i style="background:#e3ddd2"></i>Unassigned ${money(ready)} · ${pct(ready, income)}</li>
        </ul>
      </section>

      <section class="card">
        <div class="card-head"><h2>Income vs day-to-day spending</h2><span class="tag">Sep – Nov</span></div>
        ${trendChart(months)}
        <p class="muted chart-note"><span class="swatch" style="background:#0f766e"></span> Income &nbsp; <span class="swatch" style="background:#d8cfc0"></span> Spending — income holds at $6,400 while spending stays near $4,000 a month.</p>
      </section>

      <section class="card moves">
        <div class="card-head"><h2>Three moves this week</h2></div>
        <ol>${movesList}</ol>
      </section>
    </div>

    <div class="col">
      <section class="card">
        <div class="card-head"><h2>Envelopes — ${monthLabel}</h2><a href="#/ledger">Ledger →</a></div>
        <p class="muted card-sub">Tap a budget figure to change it; Ready to Assign updates at once.</p>
        <table class="envelopes">
          <thead><tr><th>Envelope</th><th class="num">Budget</th><th class="num">Spent</th><th>Used</th><th class="num">Left</th></tr></thead>
          <tbody>${envelopeRows}</tbody>
        </table>
        <p class="muted due-line">December bills total ${money(unpaidBills(state.bills).reduce((s, b) => s + b.amount, 0))} across ${unpaidBills(state.bills).length} ${unpaidBills(state.bills).length === 1 ? 'bill' : 'bills'}${nextBillLine(state.bills)} <a href="#/bills">All bills →</a></p>
      </section>
    </div>
  </div>`;
}

export function bind(root) {
  // Month switcher: re-render the desk on the chosen month. A no-op store
  // update is the re-render trigger — the month itself is view-local.
  root.querySelectorAll('.month-btn').forEach((button) => {
    button.addEventListener('click', () => {
      viewMonth = button.dataset.month;
      update(() => {});
    });
  });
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
  // 1-click moves: each one mutates the store and re-renders, so every
  // KPI, envelope row and the moves list itself update at once. A move is
  // recorded in appliedMoves, so it can never fire twice.
  root.querySelectorAll('[data-move]').forEach((button) => {
    button.addEventListener('click', () => {
      const kind = button.dataset.move;
      update((state) => {
        if (!Array.isArray(state.appliedMoves)) state.appliedMoves = [];
        if (kind === 'cover-over') {
          const target = state.envelopes.find((e) => e.id === button.dataset.target);
          const donor = state.envelopes.find((e) => e.id === button.dataset.donor);
          const amount = round2(Number(button.dataset.amount) || 0);
          if (!target || !donor || amount <= 0) return;
          if (state.appliedMoves.some((a) => a.id === 'cover-over' && a.target === target.id)) return;
          target.budget = round2(target.budget + amount);
          donor.budget = round2(donor.budget - amount);
          state.appliedMoves.push({ id: 'cover-over', target: target.id, note: `${target.label} covered — ${money(amount)} moved from ${donor.label}.` });
        } else if (kind === 'ready-emergency') {
          // Zero-based: the unassigned remainder goes into the emergency
          // fund. Both the envelope budget (so Ready to Assign hits $0)
          // and the fund's saved balance rise by the same amount, and the
          // move is recorded so it can never fire twice.
          if (state.appliedMoves.some((a) => a.id === 'ready-emergency')) return;
          const amount = round2(incomeTotal() - assignedTotal(state.envelopes));
          if (amount <= 0) return;
          const fund = state.funds.find((f) => f.id === 'emergency');
          const env = state.envelopes.find((e) => e.id === 'emergency');
          if (!fund || !env) return;
          fund.saved = round2(fund.saved + amount);
          env.budget = round2(env.budget + amount);
          state.appliedMoves.push({ id: 'ready-emergency', note: `Gave the last ${money(amount)} a job — moved it into the emergency fund.` });
        } else if (kind === 'avalanche-extra') {
          if (state.extraDebt >= 500) return;
          if (state.appliedMoves.some((a) => a.id === 'avalanche-extra')) return;
          state.extraDebt = 500;
          state.appliedMoves.push({ id: 'avalanche-extra', note: 'Extra debt payment raised to $500 a month.' });
        }
      });
    });
  });
  bindChartTips(root, '.trend-month', 'trend-tip', (el) => [
    `${el.dataset.month} — ${money(Number(el.dataset.income))} in · ${money(Number(el.dataset.spent))} out`,
  ]);
}
