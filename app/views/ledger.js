// Ledger — every purchase, searchable, filterable, editable in place.
// The quick-add drawer writes straight into the shared store, so the
// Command Desk, the calendar and the trend chart all move with it.
import { money, money2, shortDate, escapeHtml } from '../format.js';
import { getState, update } from '../store.js';
import { ENVELOPES } from '../data.js';

let query = '';
let monthFilter = 'all';
let categoryFilter = 'all';
let sortKey = 'date';
let sortDir = -1; // date newest first is the default
let lastDeleted = null;
let toastTimer = null;

function filteredTxs(state) {
  const q = query.trim().toLowerCase();
  const rows = state.txs
    .filter((tx) => (monthFilter === 'all' || tx.date.startsWith(monthFilter)))
    .filter((tx) => (categoryFilter === 'all' || tx.env === categoryFilter))
    .filter((tx) => !q || tx.note.toLowerCase().includes(q) || tx.env.includes(q));
  const sorted = rows.slice();
  if (sortKey === 'date') {
    sorted.sort((a, b) => sortDir * (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  } else {
    sorted.sort((a, b) => sortDir * (a.amount - b.amount));
  }
  return sorted;
}

export function html() {
  const state = getState();
  const rows = filteredTxs(state);
  const total = rows.reduce((sum, tx) => sum + tx.amount, 0);
  const months = [...new Set(state.txs.map((tx) => tx.date.slice(0, 7)))].sort().reverse();
  const label = (id) => (ENVELOPES.find((e) => e.id === id) || { label: id }).label;

  // Quick category chips: one tap filters the table to an envelope, with
  // its 3-month total printed on the chip — a visual summary, not a menu.
  const chipTotals = {};
  for (const tx of state.txs) chipTotals[tx.env] = (chipTotals[tx.env] || 0) + tx.amount;
  const allTotal = state.txs.reduce((s, tx) => s + tx.amount, 0);
  const chips = [`<button class="chip${categoryFilter === 'all' ? ' chip-on' : ''}" data-chip="all">All · ${money(allTotal)}</button>`]
    .concat(ENVELOPES.filter((e) => e.group !== 'future' && chipTotals[e.id]).map((e) =>
      `<button class="chip${categoryFilter === e.id ? ' chip-on' : ''}" data-chip="${e.id}">${e.label} · ${money(chipTotals[e.id])}</button>`))
    .join('');

  const body = rows.map((tx, i) => {
    const index = state.txs.indexOf(tx);
    return `<tr>
      <td>${shortDate(tx.date)}</td>
      <td><select class="row-cat" data-index="${index}" aria-label="Category for ${escapeHtml(tx.note)}">
        ${ENVELOPES.filter((e) => e.group !== 'future').map((e) => `<option value="${e.id}" ${e.id === tx.env ? 'selected' : ''}>${e.label}</option>`).join('')}
      </select></td>
      <td>${escapeHtml(tx.note)}</td>
      <td class="num">${money2(tx.amount)}</td>
      <td><button class="icon-btn" data-delete="${index}" aria-label="Delete ${escapeHtml(tx.note)}" title="Delete"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg></button></td>
    </tr>`;
  }).join('');

  return `
  <section class="page-head">
    <div>
      <p class="eyebrow">Ledger · September – November 2026</p>
      <h1>Every purchase, in one place.</h1>
      <p class="lede">Search, filter, re-file a purchase into another envelope, or add one — the whole household plan updates with it.</p>
    </div>
    <button class="btn-primary" id="open-add">+ Add purchase</button>
  </section>

  <section class="card filters">
    <label>Search <input id="ledger-search" type="search" placeholder="Try “Aldi” or “fuel”" value="${escapeHtml(query)}"></label>
    <label>Month <select id="ledger-month">
      <option value="all">All three months</option>
      ${months.map((m) => `<option value="${m}" ${m === monthFilter ? 'selected' : ''}>${m}</option>`).join('')}
    </select></label>
    <label>Envelope <select id="ledger-cat">
      <option value="all">All envelopes</option>
      ${ENVELOPES.filter((e) => e.group !== 'future').map((e) => `<option value="${e.id}" ${e.id === categoryFilter ? 'selected' : ''}>${e.label}</option>`).join('')}
    </select></label>
    <span class="sort-group"><span class="sort-label">Sort</span>
      <button class="btn-ghost sort-btn" id="sort-date" aria-pressed="${sortKey === 'date'}">${sortKey === 'date' ? (sortDir === -1 ? 'Date ↓' : 'Date ↑') : 'Date'}</button>
      <button class="btn-ghost sort-btn" id="sort-amount" aria-pressed="${sortKey === 'amount'}">${sortKey === 'amount' ? (sortDir === -1 ? 'Amount ↓' : 'Amount ↑') : 'Amount'}</button>
    </span>
    <span class="filter-total">${rows.length} purchases · ${money(total)}</span>
    <button class="btn-ghost" id="export-csv">Export CSV</button>
  </section>

  <section class="card chip-row" aria-label="Filter by envelope">${chips}</section>

  <section class="card">
    <table class="ledger">
      <thead><tr><th>Date</th><th>Envelope</th><th>Purchase</th><th class="num">Amount</th><th></th></tr></thead>
      <tbody>${body || '<tr><td colspan="5" class="muted">Nothing matches — clear the search or try another month.</td></tr>'}</tbody>
    </table>
  </section>

  <div class="drawer" id="add-drawer" hidden>
    <form id="add-form" class="drawer-card">
      <h2>Add a purchase</h2>
      <label>Date <input name="date" type="date" value="2026-11-26" required></label>
      <label>Envelope <select name="env">
        ${ENVELOPES.filter((e) => e.group !== 'future').map((e) => `<option value="${e.id}">${e.label}</option>`).join('')}
      </select></label>
      <label>What was it? <input name="note" type="text" placeholder="Weekly shop — Aldi" required maxlength="80"></label>
      <label>Amount ($) <input name="amount" type="number" min="0.01" step="0.01" placeholder="42.50" required></label>
      <div class="drawer-actions">
        <button type="submit" class="btn-primary">Add to the ledger</button>
        <button type="button" class="btn-ghost" id="close-add">Cancel</button>
      </div>
      <p class="muted">Saved on this device only. Nothing leaves the browser.</p>
    </form>
  </div>`;
}

function showUndoToast(tx) {
  let toast = document.getElementById('undo-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'undo-toast';
    toast.className = 'toast';
    toast.hidden = true;
    toast.innerHTML = 'Deleted <span id="undo-note"></span> <button id="undo-btn" class="toast-btn" type="button">Undo</button>';
    document.body.appendChild(toast);
    toast.querySelector('#undo-btn').addEventListener('click', () => {
      if (!lastDeleted) return;
      const { tx: saved, index } = lastDeleted;
      lastDeleted = null;
      toast.hidden = true;
      update((state) => { state.txs.splice(index, 0, saved); });
    });
  }
  toast.querySelector('#undo-note').textContent = `“${tx.note}”`;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; lastDeleted = null; }, 6000);
}

export function bind(root) {
  const rerender = () => {
    const view = document.getElementById('view');
    view.innerHTML = html();
    bind(view);
    const search = document.getElementById('ledger-search');
    if (search) { search.focus(); search.setSelectionRange(search.value.length, search.value.length); }
  };

  root.querySelector('#ledger-search').addEventListener('input', (event) => {
    query = event.target.value;
    const view = document.getElementById('view');
    view.innerHTML = html();
    bind(view);
    const search = document.getElementById('ledger-search');
    search.focus();
    search.setSelectionRange(search.value.length, search.value.length);
  });
  root.querySelector('#ledger-month').addEventListener('change', (event) => {
    monthFilter = event.target.value;
    rerender();
  });
  root.querySelector('#ledger-cat').addEventListener('change', (event) => {
    categoryFilter = event.target.value;
    rerender();
  });
  root.querySelectorAll('[data-chip]').forEach((button) => {
    button.addEventListener('click', () => {
      categoryFilter = button.dataset.chip;
      rerender();
    });
  });
  root.querySelector('#open-add').addEventListener('click', () => {
    root.querySelector('#add-drawer').hidden = false;
  });
  root.querySelector('#close-add').addEventListener('click', () => {
    root.querySelector('#add-drawer').hidden = true;
  });
  root.querySelector('#add-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = new FormData(event.target);
    update((state) => {
      state.txs.push({
        date: String(form.get('date')),
        env: String(form.get('env')),
        note: String(form.get('note')).trim(),
        amount: Math.round(Number(form.get('amount')) * 100) / 100,
      });
    });
  });
  root.querySelectorAll('.row-cat').forEach((select) => {
    select.addEventListener('change', () => {
      const index = Number(select.dataset.index);
      update((state) => { state.txs[index].env = select.value; });
    });
  });
  root.querySelector('#sort-date').addEventListener('click', () => {
    if (sortKey === 'date') sortDir *= -1;
    else { sortKey = 'date'; sortDir = -1; }
    rerender();
  });
  root.querySelector('#sort-amount').addEventListener('click', () => {
    if (sortKey === 'amount') sortDir *= -1;
    else { sortKey = 'amount'; sortDir = -1; }
    rerender();
  });
  root.querySelectorAll('[data-delete]').forEach((button) => {
    button.addEventListener('click', () => {
      const index = Number(button.dataset.delete);
      const tx = getState().txs[index];
      if (!tx) return;
      lastDeleted = { tx, index };
      update((state) => { state.txs.splice(index, 1); });
      showUndoToast(tx);
    });
  });
  root.querySelector('#export-csv').addEventListener('click', () => {
    const state = getState();
    const lines = ['date,envelope,note,amount', ...filteredTxs(state).map((tx) => `${tx.date},${tx.env},"${tx.note.replace(/"/g, '""')}",${tx.amount.toFixed(2)}`)];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'alabaster-ledger.csv';
    link.click();
    URL.revokeObjectURL(url);
  });
}
