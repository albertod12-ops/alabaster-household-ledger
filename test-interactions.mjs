// Alabaster browser test: drives chrome-headless-shell over CDP (Node
// standard library only — global WebSocket, no packages). Serves nothing
// itself; expects `node serve.ts --port 8131` and a headless shell with
// --remote-debugging-port=9223 already running. Usage: node test-interactions.mjs
// Writes the four screenshots to screenshots/ and exits 1 on any failure.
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
  note(!/NaN|undefined/.test(text), `${name}: no NaN/undefined in text`);
}
async function noOverflow(name) {
  const overflow = await evaluate('document.documentElement.scrollWidth > window.innerWidth + 1');
  note(!overflow, `${name}: no horizontal overflow`);
}

await send('Page.enable');
await send('Runtime.enable');
mkdirSync(SHOTS, { recursive: true });

// --- Cover, desktop ---
await navigate('#/', 1280, 800);
let text = await bodyText();
for (const needle of ['READY TO ASSIGN', '$540', 'Every dollar has a job', 'Envelopes — November', 'Due soon', 'Three moves this week', 'Income vs day-to-day spending']) {
  note(text.includes(needle), `cover shows "${needle}"`);
}
hasNoJunk(text, 'cover');
await noOverflow('cover desktop');
await screenshot('01-cover.jpg');

// Home interaction: raise Groceries budget 720 -> 800, Ready to Assign must fall $80.
await evaluate(`(() => { const input = document.querySelector('[data-envelope="groceries"]'); input.value = '800'; input.dispatchEvent(new Event('change', {bubbles:true})); return true; })()`);
await sleep(400);
text = await bodyText();
note(text.includes('$460'), 'budget edit: Ready to Assign $540 -> $460');
// Restore by resetting the demo through the header button (confirm dialog auto-accepted below).
await evaluate(`(() => { window.confirm = () => true; document.getElementById('reset-demo').click(); return true; })()`);
await sleep(400);
text = await bodyText();
note(text.includes('$540'), 'reset demo restores $540 Ready to Assign');

// --- Ledger, desktop ---
await navigate('#/ledger', 1280, 800);
text = await bodyText();
for (const needle of ['Every purchase, in one place', 'Add purchase', 'Export CSV', 'November rent']) {
  note(text.includes(needle), `ledger shows "${needle}"`);
}
hasNoJunk(text, 'ledger');
// Search "Aldi": only Aldi rows remain.
await evaluate(`(() => { const s = document.getElementById('ledger-search'); s.value = 'Aldi'; s.dispatchEvent(new Event('input', {bubbles:true})); return true; })()`);
await sleep(500);
let rows = await evaluate(`document.querySelectorAll('.ledger tbody tr').length`);
note(rows === 12, `ledger search "Aldi" shows 12 rows (got ${rows})`);
// Clear search, then shoot the ledger in its pristine demo state — the
// quick-add test below must not appear in the submitted screenshot.
await evaluate(`(() => { const s = document.getElementById('ledger-search'); s.value = ''; s.dispatchEvent(new Event('input', {bubbles:true})); return true; })()`);
await sleep(400);
await noOverflow('ledger desktop');
await screenshot('02-ledger.jpg');
await evaluate(`(() => { document.getElementById('open-add').click(); const f = document.getElementById('add-form'); f.note.value = 'Test apples — corner shop'; f.amount.value = '12.50'; f.querySelector('[type=submit]').click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('Test apples'), 'quick-add: new purchase appears in ledger');
// Undo the test purchase (delete its row) so the demo stays pristine.
await evaluate(`(() => { const rows = [...document.querySelectorAll('.ledger tbody tr')]; const row = rows.find(r => r.textContent.includes('Test apples')); if (row) row.querySelector('[data-delete]').click(); return true; })()`);
await sleep(400);

// --- Bills, desktop ---
await navigate('#/bills', 1280, 800);
text = await bodyText();
for (const needle of ['Nothing due catches you out', 'December 2026', 'STILL TO PAY IN DECEMBER', '$2,614', 'Rent — Maple Court']) {
  note(text.includes(needle), `bills shows "${needle}"`);
}
hasNoJunk(text, 'bills');
await evaluate(`(() => { [...document.querySelectorAll('[data-bill]')].find(b => b.dataset.bill === 'rent').click(); return true; })()`);
await sleep(400);
text = await bodyText();
note(text.includes('$764'), 'bills: marking rent paid drops still-to-pay $2,614 -> $764');
await evaluate(`(() => { [...document.querySelectorAll('[data-bill]')].find(b => b.dataset.bill === 'rent').click(); return true; })()`);
await sleep(300);
await noOverflow('bills desktop');

// --- Funds, desktop ---
await navigate('#/funds', 1280, 800);
text = await bodyText();
for (const needle of ['Save for the known, kill the costly', 'Emergency fund', 'Snowball', 'Avalanche', 'Balance over time', 'Avalanche wins here']) {
  note(text.includes(needle), `funds shows "${needle}"`);
}
hasNoJunk(text, 'funds');
// Shoot the funds page in its default state ($400 extra, $8,400 fund)
// before the interaction tests below move the slider and the fund.
await noOverflow('funds desktop');
await screenshot('03-funds.jpg');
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
// Restore demo state for the remaining shots.
await evaluate(`(() => { window.confirm = () => true; document.getElementById('reset-demo').click(); return true; })()`);
await sleep(400);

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
// The Planning case preset restores the defaults.
await evaluate(`(() => { [...document.querySelectorAll('[data-preset]')].find(b => b.dataset.preset === 'planning').click(); return true; })()`);
await sleep(500);
text = await bodyText();
note(text.includes('6.3'), 'stress: Planning case preset restores 6.3 months runway');
await noOverflow('stress desktop');

// --- Cover, phone ---
await navigate('#/', 390, 844);
text = await bodyText();
for (const needle of ['READY TO ASSIGN', '$540', 'Envelopes — November']) {
  note(text.includes(needle), `phone cover shows "${needle}"`);
}
hasNoJunk(text, 'phone cover');
await noOverflow('cover phone');
await screenshot('04-cover-phone.jpg');

// Console errors collected across all routes.
note(consoleErrors.length === 0, 'no console errors or page exceptions', consoleErrors.join(' | ').slice(0, 400));

console.log(`\n${passed} passed, ${failures.length} failed.`);
if (failures.length) {
  console.error('FAILURES:\n' + failures.map((f) => ' - ' + f).join('\n'));
  process.exit(1);
}
ws.close();
