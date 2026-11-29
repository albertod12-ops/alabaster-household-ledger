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
for (const needle of ['READY TO ASSIGN', '$540', 'Every dollar has a job', 'Envelopes — November', 'Due soon', 'Three moves this week', 'Income vs day-to-day spending']) {
  note(text.includes(needle), `cover shows "${needle}"`);
}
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
// Item 3: trend chart labels are Sep/Oct/Nov, tooltip group is in the DOM.
note(text.includes('Sep · $3,987') && text.includes('Oct · $4,113') && text.includes('Nov · $4,195'), 'trend chart: x labels are Sep/Oct/Nov');
note(!text.includes('09 · $') && !text.includes('10 · $') && !text.includes('11 · $'), 'trend chart: no "09/10/11" labels');
note(await evaluate(`!!document.getElementById('trend-tip')`), 'trend chart: tooltip group present in DOM');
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
await evaluate(`(() => { [...document.querySelectorAll('[data-bill]')].find(b => b.dataset.bill === 'rent').click(); return true; })()`);
await sleep(400);
text = await bodyText();
note(text.includes('$764'), 'bills: marking rent paid drops still-to-pay $2,614 -> $764');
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
// Item 3: payoff chart has a Y axis, month ticks, and a tooltip in the DOM.
note(text.includes('$8,000') && text.includes('$4,000'), 'payoff chart: Y axis shows $ ticks');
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
