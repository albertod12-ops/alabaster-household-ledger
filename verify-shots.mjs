// Alabaster verification shots: pristine demo state, all 5 desktop tabs at
// 1280x800 plus mobile at 390x844, into screenshots-verify/ (NOT
// screenshots/, which keeps exactly the 4 submitted files). Run after
// test-interactions.mjs; it resets the demo first so every shot is pristine.
import { writeFileSync, mkdirSync } from 'node:fs';

const BASE = 'http://127.0.0.1:8131';
const DEBUG = 'http://127.0.0.1:9223';
const OUT = 'screenshots-verify';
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
let navCount = 1000;
async function shot(hash, width, height, name) {
  navCount++;
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `${BASE}/?n=${navCount}${hash}` });
  await sleep(1400);
  const capture = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
  writeFileSync(`${OUT}/${name}`, Buffer.from(capture.data, 'base64'));
  console.log(`shot ${name} (${width}x${height} ${hash})`);
}

await send('Page.enable');
await send('Runtime.enable');
mkdirSync(OUT, { recursive: true });

// Pristine demo first: reset in case the interaction run left any state.
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: `${BASE}/?n=${navCount++}#/` });
await sleep(1400);
await evaluate(`(() => { window.confirm = () => true; document.getElementById('reset-demo').click(); return true; })()`);
await sleep(400);

await shot('#/', 1280, 800, 'v-cover.jpg');
await shot('#/ledger', 1280, 800, 'v-ledger.jpg');
await shot('#/bills', 1280, 800, 'v-bills.jpg');
await shot('#/funds', 1280, 800, 'v-funds.jpg');
await shot('#/stress', 1280, 800, 'v-stress.jpg');
await shot('#/', 390, 844, 'v-cover-phone.jpg');
await shot('#/stress', 390, 844, 'v-stress-phone.jpg');
console.log('verify shots done.');
ws.close();
