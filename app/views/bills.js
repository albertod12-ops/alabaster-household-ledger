// Bills & cash-flow calendar — December 2026 on a grid, each bill on its
// due date. Marking one paid updates the totals and the Command Desk live.
import { money, shortDate } from '../format.js';
import { getState, update } from '../store.js';

export function html() {
  const state = getState();
  const bills = state.bills;
  const unpaid = bills.filter((b) => !b.paid);
  const paidTotal = bills.filter((b) => b.paid).reduce((s, b) => s + b.amount, 0);
  const unpaidTotal = unpaid.reduce((s, b) => s + b.amount, 0);

  // December 2026: 1 December is a Tuesday. Build the month grid.
  const firstWeekday = 2; // 0 = Sunday
  const daysInMonth = 31;
  const byDay = {};
  for (const bill of bills) byDay[Number(bill.due.slice(8))] = bill;
  const cells = [];
  for (let i = 0; i < firstWeekday; i++) cells.push('<td class="cal-empty"></td>');
  for (let day = 1; day <= daysInMonth; day++) {
    const bill = byDay[day];
    cells.push(bill
      ? `<td class="cal-day ${bill.paid ? 'cal-paid' : 'cal-due'}"><span class="cal-num">${day}</span><span class="cal-bill">${bill.label.split(' — ')[0]} · ${money(bill.amount)}</span><span class="cal-state">${bill.paid ? 'Paid ✓' : 'Due'}</span></td>`
      : `<td class="cal-day"><span class="cal-num">${day}</span></td>`);
  }
  while (cells.length % 7 !== 0) cells.push('<td class="cal-empty"></td>');
  const rows = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(`<tr>${cells.slice(i, i + 7).join('')}</tr>`);

  const list = bills.map((bill) => `<tr>
    <td>${bill.label}</td>
    <td class="num">${money(bill.amount)}</td>
    <td>${shortDate(bill.due)}</td>
    <td>${bill.paid ? '<span class="paid-tag">Paid ✓</span>' : '<span class="due-tag">Unpaid</span>'}</td>
    <td><button class="btn-small" data-bill="${bill.id}">${bill.paid ? 'Mark unpaid' : 'Mark paid'}</button></td>
  </tr>`).join('');

  // December at a glance, week by week: what lands when, and what of it
  // is still unpaid — the cash-flow shape of the month in one line.
  const weeks = [
    { label: 'Week 1 · Dec 1–7', from: 1, to: 7 },
    { label: 'Week 2 · Dec 8–14', from: 8, to: 14 },
    { label: 'Week 3 · Dec 15–21', from: 15, to: 21 },
    { label: 'Week 4 · Dec 22–28', from: 22, to: 28 },
  ].map((w) => {
    const inWeek = bills.filter((b) => { const d = Number(b.due.slice(8)); return d >= w.from && d <= w.to; });
    const due = inWeek.filter((b) => !b.paid).reduce((s, b) => s + b.amount, 0);
    const all = inWeek.reduce((s, b) => s + b.amount, 0);
    return `<div class="week-cell"><p class="label">${w.label}</p><p class="week-amount">${money(due)}</p><p class="muted">due · ${money(all)} in ${inWeek.length} bill${inWeek.length === 1 ? '' : 's'}</p></div>`;
  }).join('');

  return `
  <section class="page-head">
    <div>
      <p class="eyebrow">Bills · December 2026</p>
      <h1>Nothing due catches you out.</h1>
      <p class="lede">Seven bills, ${money(unpaidTotal)} still to pay in December. Mark one paid and every total on the site moves.</p>
    </div>
    <div class="ready-card">
      <p class="label">Still to pay in December</p>
      <p class="ready-amount">${money(unpaidTotal)}</p>
      <p class="muted">${money(paidTotal)} already paid · ${unpaid.length} of ${bills.length} bills open</p>
    </div>
  </section>

  <section class="card week-strip" aria-label="December week by week">${weeks}</section>

  <section class="card">
    <div class="card-head"><h2>December 2026</h2><span class="tag">Due dates on the grid</span></div>
    <table class="calendar">
      <thead><tr><th>Sun</th><th>Mon</th><th>Tue</th><th>Wed</th><th>Thu</th><th>Fri</th><th>Sat</th></tr></thead>
      <tbody>${rows.join('')}</tbody>
    </table>
  </section>

  <section class="card">
    <div class="card-head"><h2>All December bills</h2></div>
    <table class="ledger">
      <thead><tr><th>Bill</th><th class="num">Amount</th><th>Due</th><th>Status</th><th></th></tr></thead>
      <tbody>${list}</tbody>
    </table>
    <p class="muted">The tightest week is 1–8 December: rent $1,850 and electric $142 fall within eight days — $1,992 before the first December paycheque.</p>
  </section>`;
}

export function bind(root) {
  root.querySelectorAll('[data-bill]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = button.dataset.bill;
      update((state) => {
        const bill = state.bills.find((b) => b.id === id);
        if (bill) bill.paid = !bill.paid;
      });
    });
  });
}
