// Alabaster browser test: drives chrome-headless-shell over CDP (Node
// standard library only — global WebSocket, no packages). Serves nothing
// itself; expects `node serve.ts --port 8131` and a headless shell with
// --remote-debugging-port=9223 already running. Usage: node test-interactions.mjs
// Writes the four screenshots to screenshots/ and exits 1 on any failure.
// Screenshots are always taken in the pristine demo state, BEFORE the
// interaction tests on that route mutate anything.
import { writeFileSync, mkdirSync } from 'node:fs';

const BASE = 'http://127.0.0.1:8131';
const DEBUG = 'http://127.0.0.1:9223';
const SHOTS = 'screenshots';
const failures = [];
const consoleErrors = [];
let passed = 0;

function note(ok, name, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (ok) passed++;
  else failures.push(name);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const targets = await (await fetch(`${DEBUG}/json/list`)).json();
const page = targets.find((t) => t.type === 'page');
if (!page) throw new Error('no CDP page target — is chrome-headless-shell running?');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});
let nextId = 1;
const pending = new Map();
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  }
  if (message.method === 'Runtime.exceptionThrown') {
    consoleErrors.push('exception: ' + JSON.stringify(message.params.exceptionDetails).slice(0, 300));
  }
  if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
    consoleErrors.push('console.error: ' + message.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300));
  }
};
function send(method, params = {}) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}
async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error('evaluate failed: ' + JSON.stringify(result.exceptionDetails).slice(0, 300));
  return result.result.value;
}
// A hash-only navigation is same-document: the module graph stays loaded.
// A fresh query string forces a real document reload (and fresh modules)
// on every route, so a fix to a source file is actually what gets tested.
let navCount = 0;
async function navigate(hash, width, height) {
  navCount++;
  // mobile:false on purpose: with mobile:true this headless shell lays the
  // page out at 429 CSS px while the screenshot is 390 px wide, cropping
  // the right edge. The 390 px media-query layout is what is being tested.
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `${BASE}/?n=${navCount}${hash}` });
  await sleep(1400);
}
async function screenshot(name) {
  const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
  writeFileSync(`${SHOTS}/${name}`, Buffer.from(shot.data, 'base64'));
}
async function bodyText() {
  return evaluate('document.body.innerText');
}
function hasNoJunk(text, name) {
  note(!/NaN|undefined|-0\.00/.test(text), `${name}: no NaN/undefined/-0.00 in text`);
}
async function noOverflow(name) {
  const overflow = await evaluate('document.documentElement.scrollWidth > window.innerWidth + 1');
  note(!overflow, `${name}: no horizontal overflow`);
}
async function resetDemo() {
  await evaluate(`(() => { window.confirm = () => true; document.getElementById('reset-demo').click(); return true; })()`);
  await sleep(400);
}

await send('Page.enable');
await send('Runtime.enable');
mkdirSync(SHOTS, { recursive: true });

// --- Cover, desktop (pristine shot first) ---
await navigate('#/', 1280, 800);
let text = await bodyText();
for (const needle of ['READY TO ASSIGN', '$540', 'Every dollar has a job', 'Envelopes — November', 'Three moves this week', 'Income vs day-to-day spending', 'December bills total $2,614 across 7 bills']) {
  note(text.includes(needle), `cover shows "${needle}"`);
}
// Round 3, item 3a: the cut-off "Due soon" card is gone; bills live in one
// concise line under the envelopes table instead.
note(!text.includes('Due soon'), 'cover: no "Due soon" card to be cut at the bottom edge');
hasNoJunk(text, 'cover');
await noOverflow('cover desktop');
await screenshot('01-cover.jpg');

// Item 1: dynamic subtitle — $540 still to assign, never "every dollar assigned".
note(text.includes('$540 still to assign'), 'cover subtitle: "$540 still to assign" with $540 unassigned');
note(!text.includes('every dollar assigned'), 'cover subtitle: no "every dollar assigned" while $540 is unassigned');
// Item 1: LEFT IN ENVELOPES subtext names the $1,400 Future allocation.
note(text.includes('Future already has its $1,400'), 'cover KPI: "Left in envelopes" subtext names the $1,400 Future allocation');
// Item 1: overspent labels read "$28.05 over" / "$2.50 over", never "+$28.05".
note(text.includes('$28.05 over'), 'cover envelopes: Groceries shows "$28.05 over"');
note(text.includes('$2.50 over'), 'cover envelopes: Utilities shows "$2.50 over"');
note(!text.includes('+$28.05') && !text.includes('+$2.50'), 'cover envelopes: no "+$…" overspent labels');
// Item 2: BUDGET column carries a "$" prefix and an input affordance.
note(await evaluate(`document.querySelector('.budget-wrap .budget-dollar')?.textContent === '$'`), 'cover envelopes: BUDGET cells show a "$" prefix');
// Round 3, item 3d: the "$" sits tight against the number, like SPENT.
const budgetGap = await evaluate(`(() => {
  const wrap = document.querySelector('.budget-wrap');
  const dollar = wrap.querySelector('.budget-dollar').getBoundingClientRect();
  const input = wrap.querySelector('.budget-input').getBoundingClientRect();
  return input.left - dollar.right;
})()`);
note(budgetGap <= 3, `cover envelopes: "$" tight against the budget number (gap ${budgetGap.toFixed(1)} px)`);
// Item 3: trend chart labels are Sep/Oct/Nov only (values already sit above
// the bars), tooltip group is in the DOM.
note(await evaluate(`[...document.querySelectorAll('.trend-month .trend-x')].map(t => t.textContent).join(',')`) === 'Sep,Oct,Nov', 'trend chart: x labels are Sep/Oct/Nov only');
note(await evaluate(`![...document.querySelectorAll('.trend-month text')].some(t => t.textContent.includes('· $'))`), 'trend chart: no duplicated values on the x axis');
note(await evaluate(`!!document.getElementById('trend-tip')`), 'trend chart: tooltip group present in DOM');
// Round 3, item 3b: the "avg $4,098" label sits in a paper pill above its
// line, and every spending value clears the dashed line (2x-zoom proof).
note(await evaluate(`!!document.querySelector('.avg-pill')`), 'trend chart: average label sits in a background pill');
const avgClear = await evaluate(`(() => {
  const line = document.querySelector('line[stroke-dasharray="4 3"]');
  const lineY = Number(line.getAttribute('y1'));
  const labels = [...document.querySelectorAll('.trend-month .trend-value')].filter(t => t.textContent.startsWith('$3') || t.textContent.startsWith('$4'));
  return labels.map(t => { const b = t.getBBox(); return { text: t.textContent, bottom: b.y + b.height, lineY }; });
})()`);
note(avgClear.every((l) => l.bottom < l.lineY), `trend chart: spending values clear the average line (${JSON.stringify(avgClear)})`);
// Round 3, cycle 1 regression: the average pill must not touch any bar.
const pillOverlap = await evaluate(`(() => {
  const pill = document.querySelector('.avg-pill').getBBox();
  const bars = [...document.querySelectorAll('.trend-chart rect[fill="#0f766e"], .trend-chart rect[fill="#d8cfc0"]')];
  return bars.filter((b) => {
    const r = b.getBBox();
    return pill.x < r.x + r.width && pill.x + pill.width > r.x && pill.y < r.y + r.height && pill.y + pill.height > r.y;
  }).length;
})()`);
note(pillOverlap === 0, `trend chart: average pill overlaps no bar (overlaps: ${pillOverlap})`);
// Item 3: hovering a trend bar shows its tooltip with income vs spending.
await evaluate(`(() => { const g = document.querySelector('.trend-month'); g.dispatchEvent(new Event('mouseenter', {bubbles:false})); return true; })()`);
await sleep(200);
let tipVisible = await evaluate(`document.getElementById('trend-tip').getAttribute('visibility')`);
let tipText = await evaluate(`document.getElementById('trend-tip').textContent`);
note(tipVisible === 'visible' && tipText.includes('Sep') && tipText.includes('$6,400'), 'trend tooltip: hover shows Sep income $6,400 vs spending', `visibility=${tipVisible} text=${tipText}`);

// Item 2: Apply the Groceries cover move — reallocation, Ready unchanged.
await evaluate(`(() => { [...document.querySelectorAll('[data-move="cover-over"]')][0].click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('Groceries covered'), 'apply move: Groceries cover is marked applied');
note(await evaluate(`document.querySelector('[data-envelope="groceries"]').value`) === '748.05', 'apply move: Groceries budget 720 -> 748.05');
note(await evaluate(`document.querySelector('[data-envelope="dining"]').value`) === '211.95', 'apply move: Dining budget 240 -> 211.95 (the donor)');
note(text.includes('$540'), 'apply move: Ready to Assign stays $540 (reallocation, not new money)');
note(!text.includes('$28.05 over'), 'apply move: Groceries is no longer over budget');
// The same move cannot fire twice: the applied entry has no Apply button.
note(await evaluate(`[...document.querySelectorAll('.move-applied')].length >= 1`), 'apply move: applied entry shown, no second Apply for it');
// Restore the pristine demo before the next route.
await resetDemo();
text = await bodyText();
note(text.includes('$540'), 'reset demo restores $540 Ready to Assign');
note(await evaluate(`document.querySelector('[data-envelope="groceries"]').value`) === '720', 'reset demo restores Groceries budget 720');

// Round 4, fix 2: Move #2 gives the last $540 a job — into the emergency
// fund. Ready to Assign must land on $0 and every derived figure follows.
note(text.includes('Give the last $540 a job'), 'move #2: text states the action — "Give the last $540 a job"');
await evaluate(`(() => { [...document.querySelectorAll('[data-move="ready-emergency"]')][0].click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('Gave the last $540 a job'), 'move #2: Apply marks the $540 as given a job');
note(text.includes('every dollar assigned'), 'move #2: subtitle flips to "every dollar assigned" at $0 Ready');
note(await evaluate(`document.querySelector('.ready-amount').textContent`) === '$0', 'move #2: Ready to Assign is $0 after Apply');
note(!text.includes('Give the last $540 a job — move it'), 'move #2: the move is gone once applied (no double-apply)');
note(text.includes('Future $1,940'), 'move #2: Future allocation rises to $1,940 live');
// Cross-tab: the emergency fund itself must hold $8,940 everywhere.
await navigate('#/funds', 1280, 800);
text = await bodyText();
note(text.includes('$8,940'), 'move #2: Funds page shows the emergency fund at $8,940');
note(text.includes('Four sinking funds hold $14,040'), 'move #2: funds total rises to $14,040');
note(text.includes('8 months to full'), 'move #2: emergency fund is 8 months to full at $400 a month');
await navigate('#/stress', 1280, 800);
text = await bodyText();
note(text.includes('4.5') && text.includes('−$1,636.80 short'), 'move #2: Stress runway is 4.5 months with gap −$1,636.80 (future $1,940)');
note(text.includes('Fund holds $8,940'), 'move #2: Stress page reads the fund at $8,940');
await resetDemo();
await navigate('#/', 1280, 800);
text = await bodyText();
note(text.includes('$540') && text.includes('Give the last $540 a job'), 'reset demo restores the $540 Ready move (fund back to $8,400)');

// Round 2, item 1: Month Switcher — October, then September, then back.
await evaluate(`(() => { [...document.querySelectorAll('.month-btn')].find(b => b.dataset.month === '2026-10').click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('SPENT IN OCTOBER') && text.includes('$4,113.25'), 'month switcher: October shows $4,113.25 spent');
note(text.includes('22 purchases'), 'month switcher: October shows 22 purchases');
note(text.includes('$346.75'), 'month switcher: October "Left in envelopes" is $346.75');
note(text.includes('Envelopes — October'), 'month switcher: envelope table heading follows the month');
note(await evaluate(`document.querySelector('.month-btn[data-month="2026-10"]').getAttribute('aria-pressed')`) === 'true', 'month switcher: October button is pressed');
await evaluate(`(() => { [...document.querySelectorAll('.month-btn')].find(b => b.dataset.month === '2026-09').click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('SPENT IN SEPTEMBER') && text.includes('$3,986.90'), 'month switcher: September shows $3,986.90 spent');
note(text.includes('19 purchases'), 'month switcher: September shows 19 purchases');
note(text.includes('$473.10'), 'month switcher: September "Left in envelopes" is $473.10');
await evaluate(`(() => { [...document.querySelectorAll('.month-btn')].find(b => b.dataset.month === '2026-11').click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('SPENT IN NOVEMBER') && text.includes('$4,195.20'), 'month switcher: back to November $4,195.20');

// Round 2, item 3: static chart labels — every value printed on the chart.
const trendTexts = await evaluate(`[...document.querySelectorAll('.trend-month text')].map(t => t.textContent).join(' | ')`);
note(trendTexts.includes('$6,400'), `trend chart: income value "$6,400" printed above a bar (${trendTexts})`);
note(trendTexts.includes('$3,987') && trendTexts.includes('$4,113') && trendTexts.includes('$4,195'), 'trend chart: spending value printed above every bar');
note(text.includes('avg $4,098'), 'trend chart: average-spending reference line labelled "avg $4,098"');
note(!text.includes('Hover or tap a month'), 'trend chart: passive "Hover or tap" sentence is gone');

// Round 2, item 1: the whole envelope table AND the moves card fit in 800 px.
const coverFit = await evaluate(`(() => {
  const envCard = [...document.querySelectorAll('.card')].find(c => c.textContent.includes('Envelopes — November'));
  const movesCard = document.querySelector('.moves');
  return { envBottom: envCard.getBoundingClientRect().bottom, movesBottom: movesCard.getBoundingClientRect().bottom, vh: window.innerHeight };
})()`);
note(coverFit.envBottom <= 800, `cover fits: envelope table bottom at ${coverFit.envBottom.toFixed(0)} px of 800`, JSON.stringify(coverFit));
note(coverFit.movesBottom <= 800, `cover fits: moves card bottom at ${coverFit.movesBottom.toFixed(0)} px of 800`, JSON.stringify(coverFit));

// Home interaction (kept): raise Groceries budget 720 -> 800, Ready to Assign must fall $80.
await evaluate(`(() => { const input = document.querySelector('[data-envelope="groceries"]'); input.value = '800'; input.dispatchEvent(new Event('change', {bubbles:true})); return true; })()`);
await sleep(400);
text = await bodyText();
note(text.includes('$460'), 'budget edit: Ready to Assign $540 -> $460');
await resetDemo();
text = await bodyText();
note(text.includes('$540'), 'reset demo restores $540 Ready to Assign (after budget edit)');

// --- Ledger, desktop (pristine shot first) ---
await navigate('#/ledger', 1280, 800);
text = await bodyText();
for (const needle of ['Every purchase, in one place', 'Add purchase', 'Export CSV', 'November rent']) {
  note(text.includes(needle), `ledger shows "${needle}"`);
}
hasNoJunk(text, 'ledger');
await noOverflow('ledger desktop');
await screenshot('02-ledger.jpg');

// Item 4: ENVELOPE filter select is sized to its content (chevron near text).
const catWidth = await evaluate(`document.getElementById('ledger-cat').getBoundingClientRect().width`);
note(catWidth < 220, `ledger: ENVELOPE select is content-sized (${catWidth.toFixed(0)} px wide)`);
// Round 3, item 5: row ENVELOPE selects are tight — chevron near the text.
const rowCatWidth = await evaluate(`document.querySelector('.row-cat').getBoundingClientRect().width`);
note(rowCatWidth < 145, `ledger: row ENVELOPE select is tight (${rowCatWidth.toFixed(0)} px wide)`);
// Round 2, item 4: delete is an icon now, not red "Delete" text; chips filter.
note(await evaluate(`!!document.querySelector('[data-delete] svg')`), 'ledger: delete is an SVG icon');
note(await evaluate(`![...document.querySelectorAll('.ledger button')].some(b => b.textContent.trim() === 'Delete')`), 'ledger: no red "Delete" text on any row');
const chipCount = await evaluate(`document.querySelectorAll('.chip').length`);
note(chipCount === 10, `ledger: 10 category chips (All + 9 envelopes) (got ${chipCount})`);
note(await evaluate(`[...document.querySelectorAll('.chip')].find(c => c.dataset.chip === 'all').textContent.includes('$12,295.35')`), 'ledger: All chip shows the 3-month total $12,295.35');
await evaluate(`(() => { [...document.querySelectorAll('.chip')].find(c => c.dataset.chip === 'groceries').click(); return true; })()`);
await sleep(400);
let chipRows = await evaluate(`document.querySelectorAll('.ledger tbody tr').length`);
const allGroceries = await evaluate(`[...document.querySelectorAll('.ledger tbody tr')].every(r => r.querySelector('.row-cat').value === 'groceries')`);
note(chipRows === 17 && allGroceries, `ledger chip: Groceries filter shows 17 rows, all groceries (got ${chipRows})`);
await evaluate(`(() => { [...document.querySelectorAll('.chip')].find(c => c.dataset.chip === 'all').click(); return true; })()`);
await sleep(400);
chipRows = await evaluate(`document.querySelectorAll('.ledger tbody tr').length`);
note(chipRows === 63, `ledger chip: All restores 63 rows (got ${chipRows})`);
// Item 4: sort — default is Date newest first; Amount sorts high-to-low, then low-to-high.
let firstAmount = await evaluate(`document.querySelectorAll('.ledger tbody tr')[0].querySelectorAll('td')[3].textContent`);
let firstDate = await evaluate(`document.querySelectorAll('.ledger tbody tr')[0].querySelectorAll('td')[0].textContent`);
note(firstDate === 'Nov 24', `ledger sort: default Date newest first (first row ${firstDate})`);
await evaluate(`(() => { document.getElementById('sort-amount').click(); return true; })()`);
await sleep(400);
firstAmount = await evaluate(`document.querySelectorAll('.ledger tbody tr')[0].querySelectorAll('td')[3].textContent`);
note(firstAmount === '$1,850.00', `ledger sort: Amount ↓ puts $1,850 first (got ${firstAmount})`);
await evaluate(`(() => { document.getElementById('sort-amount').click(); return true; })()`);
await sleep(400);
firstAmount = await evaluate(`document.querySelectorAll('.ledger tbody tr')[0].querySelectorAll('td')[3].textContent`);
note(firstAmount === '$15.00', `ledger sort: Amount ↑ puts $15.00 first (got ${firstAmount})`);
await evaluate(`(() => { document.getElementById('sort-date').click(); return true; })()`);
await sleep(400);
firstDate = await evaluate(`document.querySelectorAll('.ledger tbody tr')[0].querySelectorAll('td')[0].textContent`);
note(firstDate === 'Nov 24', `ledger sort: Date toggle returns to newest first (first row ${firstDate})`);
// Search "Aldi": only Aldi rows remain.
await evaluate(`(() => { const s = document.getElementById('ledger-search'); s.value = 'Aldi'; s.dispatchEvent(new Event('input', {bubbles:true})); return true; })()`);
await sleep(500);
let rows = await evaluate(`document.querySelectorAll('.ledger tbody tr').length`);
note(rows === 12, `ledger search "Aldi" shows 12 rows (got ${rows})`);
await evaluate(`(() => { const s = document.getElementById('ledger-search'); s.value = ''; s.dispatchEvent(new Event('input', {bubbles:true})); return true; })()`);
await sleep(400);
// Item 4: Undo toast — delete a row, toast appears, Undo restores it and the totals.
await evaluate(`(() => { document.querySelectorAll('.ledger tbody tr')[0].querySelector('[data-delete]').click(); return true; })()`);
await sleep(400);
rows = await evaluate(`document.querySelectorAll('.ledger tbody tr').length`);
note(rows === 62, `ledger delete: row count 63 -> 62 (got ${rows})`);
let toastVisible = await evaluate(`!document.getElementById('undo-toast').hidden && document.getElementById('undo-toast').textContent.includes('Undo')`);
note(toastVisible, 'ledger delete: Undo toast appears with an Undo button');
await evaluate(`(() => { document.getElementById('undo-btn').click(); return true; })()`);
await sleep(400);
rows = await evaluate(`document.querySelectorAll('.ledger tbody tr').length`);
text = await bodyText();
note(rows === 63, `ledger undo: row count restored to 63 (got ${rows})`);
note(text.includes('$12,295.35'), 'ledger undo: total restored to $12,295.35');
// Quick-add, then delete it again so the demo stays pristine.
await evaluate(`(() => { document.getElementById('open-add').click(); const f = document.getElementById('add-form'); f.note.value = 'Test apples — corner shop'; f.amount.value = '12.50'; f.querySelector('[type=submit]').click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('Test apples'), 'quick-add: new purchase appears in ledger');
await evaluate(`(() => { const rows = [...document.querySelectorAll('.ledger tbody tr')]; const row = rows.find(r => r.textContent.includes('Test apples')); if (row) row.querySelector('[data-delete]').click(); return true; })()`);
await sleep(400);

// Item 5: Export CSV captures the real download content.
await evaluate(`(() => { window.__csv = null; const orig = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { b.text().then(t => { window.__csv = t; }); return orig(b); }; document.getElementById('export-csv').click(); return true; })()`);
await sleep(600);
const csv = await evaluate(`window.__csv`);
note(typeof csv === 'string' && csv.startsWith('date,envelope,note,amount') && csv.includes('2026-11-24'), 'export CSV: header + rows captured from the real download');
// Item 5: Export JSON + Import JSON round-trip through the real UI.
await evaluate(`(() => { window.__json = null; const orig = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { b.text().then(t => { window.__json = t; }); return orig(b); }; document.getElementById('export-json').click(); return true; })()`);
await sleep(600);
const exported = await evaluate(`window.__json`);
note(typeof exported === 'string' && JSON.parse(exported).txs.length === 63, 'export JSON: 63 transactions captured from the real download');
const mutated = await evaluate(`(() => { const doc = JSON.parse(window.__json); doc.envelopes.find(e => e.id === 'groceries').budget = 999; return JSON.stringify(doc); })()`);
await evaluate(`(() => { const file = new File([${JSON.stringify(mutated)}], 'budget.json', {type:'application/json'}); const dt = new DataTransfer(); dt.items.add(file); const input = document.getElementById('import-json'); input.files = dt.files; input.dispatchEvent(new Event('change', {bubbles:true})); return true; })()`);
await sleep(600);
await navigate('#/', 1280, 800);
text = await bodyText();
note(text.includes('$261'), 'import JSON: mutated file (Groceries $999) moves Ready to Assign to $261');
await evaluate(`(() => { const file = new File([${JSON.stringify(exported)}], 'budget.json', {type:'application/json'}); const dt = new DataTransfer(); dt.items.add(file); const input = document.getElementById('import-json'); input.files = dt.files; input.dispatchEvent(new Event('change', {bubbles:true})); return true; })()`);
await sleep(600);
text = await bodyText();
note(text.includes('$540'), 'import JSON round-trip: original export restores $540 Ready to Assign');
await resetDemo();

// --- Bills, desktop ---
await navigate('#/bills', 1280, 800);
text = await bodyText();
for (const needle of ['Nothing due catches you out', 'December 2026', 'STILL TO PAY IN DECEMBER', '$2,614', 'Rent — Maple Court']) {
  note(text.includes(needle), `bills shows "${needle}"`);
}
hasNoJunk(text, 'bills');
note(await evaluate(`document.querySelectorAll('.calendar .cal-bill').length`) === 7, 'bills: calendar shows all 7 bills on their due dates');
// Round 3, item 2: two columns — calendar left, full list right — and the
// whole page (calendar + all 7 bills) fits one 800 px screen.
const billsFit = await evaluate(`(() => {
  const cal = [...document.querySelectorAll('.bills-grid .card')][0];
  const list = [...document.querySelectorAll('.bills-grid .card')][1];
  const calBox = cal.getBoundingClientRect();
  const listBox = list.getBoundingClientRect();
  return { calLeft: calBox.left, listLeft: listBox.left, calBottom: calBox.bottom, listBottom: listBox.bottom, vh: window.innerHeight };
})()`);
note(billsFit.listLeft > billsFit.calLeft, 'bills: list sits in the right column beside the calendar', JSON.stringify(billsFit));
note(billsFit.calBottom <= 800 && billsFit.listBottom <= 800, `bills: calendar + all 7 bills fit in one screen (bottoms ${billsFit.calBottom.toFixed(0)} / ${billsFit.listBottom.toFixed(0)} px)`, JSON.stringify(billsFit));
// Round 3, item 2: clicking a calendar date highlights its bill, and back.
await evaluate(`(() => { document.querySelector('[data-bill-day="rent"]').click(); return true; })()`);
await sleep(400);
note(await evaluate(`!!document.querySelector('[data-bill-row="rent"].row-selected')`), 'bills: clicking Dec 1 highlights the rent row');
note(await evaluate(`document.querySelector('[data-bill-day="rent"]').classList.contains('cal-selected')`), 'bills: the Dec 1 cell is marked selected');
await evaluate(`(() => { document.querySelector('[data-bill-row="electric"]').click(); return true; })()`);
await sleep(400);
note(await evaluate(`document.querySelector('[data-bill-day="electric"]').classList.contains('cal-selected')`), 'bills: clicking the electric row highlights the Dec 8 cell');
note(await evaluate(`!!document.querySelector('[data-bill-row="electric"].row-selected')`), 'bills: the electric row is marked selected');
// Round 2, item 4: weekly strip — 4 weeks, Week 1 holds rent + internet.
note(await evaluate(`document.querySelectorAll('.week-cell').length`) === 4, 'bills: week strip shows 4 weeks');
note((await evaluate(`[...document.querySelectorAll('.week-cell')].map(c => c.textContent).join(' | ')`)).includes('Week 1 · Dec 1–7') && text.includes('$1,850 in 1 bill'), 'bills: Week 1 shows $1,850 due (rent alone, Dec 1)');
await evaluate(`(() => { [...document.querySelectorAll('[data-bill]')].find(b => b.dataset.bill === 'rent').click(); return true; })()`);
await sleep(400);
text = await bodyText();
note(text.includes('$764'), 'bills: marking rent paid drops still-to-pay $2,614 -> $764');
note(text.includes('WEEK 1 · DEC 1–7') && await evaluate(`[...document.querySelectorAll('.week-cell')][0].textContent.includes('$0')`), 'bills: Week 1 due falls to $0 once rent is paid');
// Round 4, fix 2: Bills sync to the Command Desk — the due-line under the
// envelopes table moves with the bills, it is not a hard-coded sentence.
await navigate('#/', 1280, 800);
text = await bodyText();
note(text.includes('December bills total $764 across 6 bills'), 'bills sync: due-line total falls to $764 across 6 bills once rent is paid');
note(text.includes('electric $142 due 8 Dec'), 'bills sync: due-line names the next bill — Electric $142 due 8 Dec');
await navigate('#/bills', 1280, 800);
await evaluate(`(() => { [...document.querySelectorAll('[data-bill]')].find(b => b.dataset.bill === 'rent').click(); return true; })()`);
await sleep(300);
await noOverflow('bills desktop');

// --- Funds, desktop (pristine shot first) ---
await navigate('#/funds', 1280, 800);
text = await bodyText();
for (const needle of ['Save for the known, kill the costly', 'Emergency fund', 'Snowball', 'Avalanche', 'Balance over time', 'Avalanche wins here']) {
  note(text.includes(needle), `funds shows "${needle}"`);
}
hasNoJunk(text, 'funds');
await noOverflow('funds desktop');
await screenshot('03-funds.jpg');
// Round 4, fix 1: Minimums only must read the SAME months and interest
// the Stress Test pauses to — one simulation, one answer, both tabs.
const fundsMinRow = await evaluate(`[...document.querySelectorAll('.plan-table tbody tr')][0].innerText`);
note(fundsMinRow.includes('59 months') && fundsMinRow.includes('$5,141.80 interest'), `funds: Minimums only is 59 months / $5,141.80 interest (${fundsMinRow.replace(/\n/g, ' ')})`);
note(!text.includes('$5,164.79'), 'funds: the old $5,164.79 minimums-only figure is gone');
note(text.includes('Save $265.60 · Debt-free mo 16'), 'payoff chart: callout "Save $265.60 · Debt-free mo 16" is on the chart');
note(text.includes('Month 0 · $8,250 owed'), 'payoff chart: "$8,250 owed" label sits at Month 0');
// Item 3: payoff chart has a Y axis, month ticks, and a tooltip in the DOM.
note(text.includes('$9,000') && text.includes('$6,000'), 'payoff chart: Y axis shows $ ticks');
// Round 3, cycle 1: no "$8,000" tick text — the Month-0 annotation owns
// that row, so the two can never crowd each other.
note(await evaluate(`![...document.querySelectorAll('svg text')].some(t => t.textContent === '$8,000')`), 'payoff chart: no "$8,000" tick label crowding the Month-0 annotation');
// Round 3, item 4: Y tops at $9,000 and the Month-0 label sits at the curve
// start (top left), with a dot marker on the curve itself.
note(text.includes('$9,000'), 'payoff chart: Y axis tops at $9,000');
note(await evaluate(`!!document.querySelector('.payoff-start-dot')`), 'payoff chart: dot marker at the curve start');
const startLabelPos = await evaluate(`(() => {
  const dot = document.querySelector('.payoff-start-dot');
  const label = [...document.querySelectorAll('svg text')].find(t => t.textContent.includes('Month 0'));
  const dotBox = dot.getBBox();
  const labelBox = label.getBBox();
  return { dotCy: dotBox.y + dotBox.height / 2, labelTop: labelBox.y, labelBottom: labelBox.y + labelBox.height, labelLeft: labelBox.x };
})()`);
note(startLabelPos.dotCy < 30 && startLabelPos.labelTop < 30, `payoff chart: Month-0 label at the top left (${JSON.stringify(startLabelPos)})`);
// Round 4, fix 3: the label baseline sits 4 px above the start dot, so its
// descenders clear the curve — the label's bottom edge must stay above
// the dot's centre.
note(startLabelPos.labelBottom <= startLabelPos.dotCy, `payoff chart: Month-0 label clears the curve (bottom ${startLabelPos.labelBottom.toFixed(1)} px vs dot centre ${startLabelPos.dotCy.toFixed(1)} px)`);
note(await evaluate(`!!document.getElementById('payoff-tip')`), 'payoff chart: comparison tooltip group present in DOM');
await evaluate(`(() => { const s = document.querySelectorAll('.payoff-slice')[6]; s.dispatchEvent(new Event('mouseenter', {bubbles:false})); return true; })()`);
await sleep(200);
tipVisible = await evaluate(`document.getElementById('payoff-tip').getAttribute('visibility')`);
tipText = await evaluate(`document.getElementById('payoff-tip').textContent`);
note(tipVisible === 'visible' && tipText.includes('Month 6') && tipText.includes('Snowball') && tipText.includes('Avalanche'), 'payoff tooltip: hover on month 6 shows both balances', `visibility=${tipVisible} text=${tipText}`);
// Slider to $800 extra: months must fall below 16.
await evaluate(`(() => { const s = document.getElementById('extra-slider'); s.value = '800'; s.dispatchEvent(new Event('input', {bubbles:true})); return true; })()`);
await sleep(500);
text = await bodyText();
note(!text.includes('16 months'), 'funds: $800 extra shortens payoff below 16 months');
// Add $100 to the emergency fund.
await evaluate(`(() => { [...document.querySelectorAll('[data-fund]')].find(b => b.dataset.fund === 'emergency').click(); return true; })()`);
await sleep(400);
text = await bodyText();
note(text.includes('$8,500'), 'funds: +$100 moves emergency fund $8,400 -> $8,500');
await resetDemo();

// --- Stress, desktop ---
await navigate('#/stress', 1280, 800);
text = await bodyText();
for (const needle of ['What if the month goes wrong', 'EMERGENCY FUND RUNWAY', '6.3', 'months', 'The shocks']) {
  note(text.includes(needle), `stress shows "${needle}"`);
}
hasNoJunk(text, 'stress');
// Round 3, item 1d: ONE unified preset group — 3 presets + 3 scenarios +
// Clear — with the active button highlighted (planning case by default).
const presetCount = await evaluate(`document.querySelectorAll('.preset-row .btn-small').length`);
note(presetCount === 7, `stress: one unified preset group with 7 buttons (got ${presetCount})`);
note(await evaluate(`document.querySelector('[data-preset="planning"]').getAttribute('aria-pressed')`) === 'true', 'stress: Planning case is highlighted by default');
// Round 3, item 1b: the monthly gap adds up in the open — the $1,400 Future
// allocation is a printed row, not a hidden term.
note(text.includes('Future commitments (savings & extra debt)'), 'stress: gap shows the "Future commitments" row');
note(text.includes('−$1,096.80 short'), 'stress: planning gap reads −$1,096.80 short ($5,120 − $4,816.80 − $1,400)');
// Round 3, item 1a: the comparison chart is compact HTML — both metrics
// fully visible inside one 800 px screen.
const compareFit = await evaluate(`(() => {
  const card = document.querySelector('.compare-card');
  const chart = document.querySelector('.compare-chart');
  return { cardBottom: card.getBoundingClientRect().bottom, chartText: chart.innerText, vh: window.innerHeight };
})()`);
note(compareFit.cardBottom <= 800, `stress: comparison card fully visible (bottom ${compareFit.cardBottom.toFixed(0)} px of 800)`, JSON.stringify(compareFit));
note(compareFit.chartText.includes('Runway') && compareFit.chartText.includes('Debt-free') && compareFit.chartText.includes('No shock') && compareFit.chartText.includes('Scenario'), 'stress: comparison chart shows Runway + Debt-free, No shock vs Scenario');
// Round 4, fix 4: the Debt-free Scenario bar is TEAL while it still
// matches No shock (16 vs 16 mo) — red would read as a loss that is not
// there. It only turns red when the payoff actually stretches.
const debtFreeFill = await evaluate(`(() => { const m = [...document.querySelectorAll('.cmp-metric')].find(x => x.querySelector('.cmp-label').textContent === 'Debt-free'); return m.querySelectorAll('.cmp-fill')[1].getAttribute('style'); })()`);
note(debtFreeFill.includes('#0f766e') && !debtFreeFill.includes('#b91c1c'), `stress: Debt-free Scenario bar is teal at 16 vs 16 mo (${debtFreeFill})`);
// Round 2, item 4: 1-click scenarios — freelance loss: 8.9 months.
await evaluate(`(() => { [...document.querySelectorAll('[data-scenario]')].find(b => b.dataset.scenario === 'freelance').click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('8.9'), 'stress scenario: lose freelance $1,200 gives 8.9 months runway');
note(text.includes('Scenario: Lose freelance $1,200'), 'stress scenario: impact card names the freelance scenario');
note(await evaluate(`document.querySelector('[data-scenario="freelance"]').getAttribute('aria-pressed')`) === 'true', 'stress scenario: freelance button is pressed');
// Round 2, item 4: rent rise — the fund still grows, the $250 shows in the numbers.
await evaluate(`(() => { [...document.querySelectorAll('[data-scenario]')].find(b => b.dataset.scenario === 'rent').click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('12+') && text.includes('months'), 'stress scenario: rent rise leaves the runway at 12+ months (growing)');
note(text.includes('Rent rise, in spending') && text.includes('$250 / mo'), 'stress scenario: rent rise shows "$250 / mo" in the numbers');
// Round 2, item 4: sudden $3,000 emergency: 4.9 months, with the debt schedule.
await evaluate(`(() => { [...document.querySelectorAll('[data-scenario]')].find(b => b.dataset.scenario === 'emergency').click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('4.9'), 'stress scenario: $3,000 emergency gives 4.9 months runway');
note(text.includes('Debt-free, extra $400/mo kept') && text.includes('16 months · $1,173.52 interest'), 'stress scenario: debt schedule with extra $400/mo is 16 months / $1,173.52');
note(text.includes('Debt-free, extra payment paused') && text.includes('59 months · $5,141.80 interest'), 'stress scenario: pausing the extra payment costs 59 months / $5,141.80');
note(fundsMinRow.includes('$5,141.80 interest'), 'unified interest: Stress paused $5,141.80 matches Funds Minimums only exactly');
const cmpText = await evaluate(`document.querySelector('.compare-chart').innerText`);
note(cmpText.includes('No shock') && cmpText.includes('Scenario') && cmpText.includes('Runway') && cmpText.includes('Debt-free'), 'stress scenario: base-vs-scenario comparison chart is drawn with labels');
// Round 2, item 4: Clear scenario restores the planning case.
await evaluate(`(() => { [...document.querySelectorAll('[data-scenario]')].find(b => b.dataset.scenario === 'clear').click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('6.3'), 'stress scenario: Clear restores the 6.3-month planning case');
note(await evaluate(`document.querySelector('[data-preset="planning"]').getAttribute('aria-pressed')`) === 'true', 'stress scenario: Clear re-highlights Planning case');
// Round 3, item 1c: survival toggles — each one re-runs gap, runway and
// the comparison chart live, and unticking restores the planning case.
const rescueCount = await evaluate(`document.querySelectorAll('[data-rescue]').length`);
note(rescueCount === 3, `stress: three survival toggles (got ${rescueCount})`);
await evaluate(`(() => { document.querySelector('[data-rescue="pauseExtra"]').click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('−$696.80 short'), 'rescue: pausing the $400 extra payment moves the gap to −$696.80');
note(text.includes('9.9'), 'rescue: pausing the extra payment lifts the runway to 9.9 months');
note(await evaluate(`document.querySelector('.compare-chart').innerText.includes('59 mo')`), 'rescue: comparison chart shows debt-free stretching to 59 mo');
// Round 4, fix 4: with the extra payment paused the payoff really does
// stretch to 59 mo — now the Debt-free Scenario bar turns red.
const debtFreeFillRed = await evaluate(`(() => { const m = [...document.querySelectorAll('.cmp-metric')].find(x => x.querySelector('.cmp-label').textContent === 'Debt-free'); return m.querySelectorAll('.cmp-fill')[1].getAttribute('style'); })()`);
note(debtFreeFillRed.includes('#b91c1c'), `stress: Debt-free Scenario bar turns red at 59 vs 16 mo (${debtFreeFillRed})`);
await evaluate(`(() => { document.querySelector('[data-rescue="pauseExtra"]').click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('6.3') && text.includes('−$1,096.80 short'), 'rescue: unticking restores the 6.3-month planning case');
const debtFreeFillBack = await evaluate(`(() => { const m = [...document.querySelectorAll('.cmp-metric')].find(x => x.querySelector('.cmp-label').textContent === 'Debt-free'); return m.querySelectorAll('.cmp-fill')[1].getAttribute('style'); })()`);
note(debtFreeFillBack.includes('#0f766e') && !debtFreeFillBack.includes('#b91c1c'), `stress: Debt-free Scenario bar is teal again once unpaused (${debtFreeFillBack})`);
await evaluate(`(() => { document.querySelector('[data-rescue="cutDiningFun"]').click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('$4,406.40'), 'rescue: cutting dining + fun drops spending to $4,406.40');
note(text.includes('10.1'), 'rescue: cutting dining + fun lifts the runway to 10.1 months');
await evaluate(`(() => { document.querySelector('[data-rescue="cutDiningFun"]').click(); return true; })()`);
await sleep(500);
await evaluate(`(() => { document.querySelector('[data-rescue="pauseSinking"]').click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('9.4'), 'rescue: pausing the $360 sinking funds lifts the runway to 9.4 months');
await evaluate(`(() => { document.querySelector('[data-rescue="pauseSinking"]').click(); return true; })()`);
await sleep(500);
await evaluate(`(() => { document.querySelectorAll('[data-rescue]').forEach(b => b.click()); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('+$73.60 ahead') && text.includes('12+'), 'rescue: all three steps together leave the fund growing (12+ months)');
await evaluate(`(() => { document.querySelectorAll('[data-rescue]').forEach(b => b.click()); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('6.3'), 'rescue: unticking all three restores the planning case');
// Max the pay cut: runway must fall.
await evaluate(`(() => { const s = document.getElementById('shock-income'); s.value = '0.5'; s.dispatchEvent(new Event('input', {bubbles:true})); return true; })()`);
await sleep(500);
text = await bodyText();
note(!text.includes('6.3'), 'stress: 50% pay cut moves runway off 6.3 months');
// Job loss preset: 50% cut -> 2.3 months runway.
await evaluate(`(() => { [...document.querySelectorAll('[data-preset]')].find(b => b.dataset.preset === 'jobloss').click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('2.3'), 'stress: Job loss preset gives 2.3 months runway');
// Mild squeeze preset: runway far above the planning case.
await evaluate(`(() => { [...document.querySelectorAll('[data-preset]')].find(b => b.dataset.preset === 'mild').click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('28.4'), 'stress: Mild squeeze preset gives 28.4 months runway');
// The Planning case preset restores the defaults.
await evaluate(`(() => { [...document.querySelectorAll('[data-preset]')].find(b => b.dataset.preset === 'planning').click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('6.3'), 'stress: Planning case preset restores 6.3 months runway');
await noOverflow('stress desktop');
await resetDemo();

// --- Cover, phone (pristine) ---
await navigate('#/', 390, 844);
text = await bodyText();
for (const needle of ['READY TO ASSIGN', '$540', 'Envelopes — November']) {
  note(text.includes(needle), `phone cover shows "${needle}"`);
}
hasNoJunk(text, 'phone cover');
await noOverflow('cover phone');
await screenshot('04-cover-phone.jpg');

// Round 2, item 2: mobile header is max 2 rows — brand + menu on row 1,
// the 5 tabs in one thin scrollable row on row 2.
const headerMetrics = await evaluate(`(() => {
  const header = document.querySelector('.site-header');
  const nav = document.querySelector('.site-nav');
  const brand = document.querySelector('.brand');
  return {
    headerH: header.getBoundingClientRect().height,
    navH: nav.getBoundingClientRect().height,
    navTop: nav.getBoundingClientRect().top - header.getBoundingClientRect().top,
    brandBottom: brand.getBoundingClientRect().bottom - header.getBoundingClientRect().top,
    tabs: [...nav.querySelectorAll('a')].map(a => a.textContent),
    desktopActionsHidden: getComputedStyle(document.querySelector('.header-actions')).display === 'none',
    menuBtnVisible: getComputedStyle(document.getElementById('util-menu-btn')).display !== 'none',
  };
})()`);
note(headerMetrics.headerH <= 100, `phone header: 2 rows, ${headerMetrics.headerH.toFixed(0)} px tall`, JSON.stringify(headerMetrics));
note(headerMetrics.navTop > headerMetrics.brandBottom - 1, 'phone header: nav sits on its own second row below the brand');
note(headerMetrics.tabs.length === 5, `phone header: 5 tabs in one row (${headerMetrics.tabs.join(', ')})`);
note(headerMetrics.desktopActionsHidden && headerMetrics.menuBtnVisible, 'phone header: desktop buttons hidden, one utility menu button shown');
// Round 3, item 5: month buttons read "Nov 2026" on the phone, the nav
// fades softly at its right scroll edge, and trend values are bigger.
const phoneMonth = await evaluate(`(() => {
  const btn = document.querySelector('.month-btn[data-month="2026-11"]');
  const longEl = btn.querySelector('.month-long');
  const shortEl = btn.querySelector('.month-short');
  return {
    longHidden: getComputedStyle(longEl).display === 'none',
    shortShown: getComputedStyle(shortEl).display !== 'none',
    shortText: shortEl.textContent,
  };
})()`);
note(phoneMonth.longHidden && phoneMonth.shortShown && phoneMonth.shortText === 'Nov 2026', `phone month buttons: short labels ("${phoneMonth.shortText}")`, JSON.stringify(phoneMonth));
const navFade = await evaluate(`getComputedStyle(document.querySelector('.site-nav')).maskImage || getComputedStyle(document.querySelector('.site-nav')).webkitMaskImage`);
note(navFade && navFade !== 'none', 'phone nav: soft fade gradient at the right scroll edge', navFade);
const phoneTrendSize = await evaluate(`Number(getComputedStyle(document.querySelector('.trend-chart .trend-value')).fontSize.replace('px', ''))`);
note(phoneTrendSize >= 12, `phone trend chart: value labels ${phoneTrendSize.toFixed(1)} px (bigger than desktop 10 px)`);
// Round 2, item 2: the utility menu opens and Export JSON really runs from it.
await evaluate(`(() => { window.__json = null; const orig = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { b.text().then(t => { window.__json = t; }); return orig(b); }; document.getElementById('util-menu-btn').click(); return true; })()`);
await sleep(300);
note(await evaluate(`!document.getElementById('util-menu').hidden`), 'phone utility menu: opens on tap');
await evaluate(`(() => { document.getElementById('export-json-m').click(); return true; })()`);
await sleep(600);
const mobileExport = await evaluate(`window.__json`);
note(typeof mobileExport === 'string' && JSON.parse(mobileExport).txs.length === 63, 'phone utility menu: Export JSON downloads 63 transactions');
note(await evaluate(`document.getElementById('util-menu').hidden`), 'phone utility menu: closes after choosing an action');
// Round 2, item 2: Reset demo from the mobile menu, with the confirm stubbed.
await evaluate(`(() => { const input = document.querySelector('[data-envelope="groceries"]'); input.value = '800'; input.dispatchEvent(new Event('change', {bubbles:true})); return true; })()`);
await sleep(400);
await evaluate(`(() => { window.confirm = () => true; document.getElementById('util-menu-btn').click(); document.getElementById('reset-demo-m').click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('$540'), 'phone utility menu: Reset demo restores $540 Ready to Assign');

// --- Ledger + Funds on phone: no overflow, no junk ---
await navigate('#/ledger', 390, 844);
text = await bodyText();
hasNoJunk(text, 'phone ledger');
await noOverflow('ledger phone');
await navigate('#/funds', 390, 844);
text = await bodyText();
hasNoJunk(text, 'phone funds');
await noOverflow('funds phone');
await navigate('#/bills', 390, 844);
text = await bodyText();
hasNoJunk(text, 'phone bills');
await noOverflow('bills phone');
await navigate('#/stress', 390, 844);
text = await bodyText();
hasNoJunk(text, 'phone stress');
await noOverflow('stress phone');

// Console errors collected across all routes.
note(consoleErrors.length === 0, 'no console errors or page exceptions', consoleErrors.join(' | ').slice(0, 400));

console.log(`\n${passed} passed, ${failures.length} failed.`);
if (failures.length) {
  console.error('FAILURES:\n' + failures.map((f) => ' - ' + f).join('\n'));
  process.exit(1);
}
ws.close();
