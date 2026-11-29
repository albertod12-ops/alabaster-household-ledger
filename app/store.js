// The single reactive store. One JSON document in localStorage; every view
// reads it through getState() and writes it through update(), which saves
// and re-renders the current route. Import and export move the whole
// document as JSON; reset restores the seed exactly.

import { TRANSACTIONS, ENVELOPES, BILLS, FUNDS, DEBTS, STRESS_DEFAULTS } from './data.js';

const KEY = 'alabaster-household-v1';

function seedState() {
  return {
    txs: TRANSACTIONS.map(([date, env, note, amount]) => ({ date, env, note, amount })),
    envelopes: ENVELOPES.map((env) => ({ ...env })),
    bills: BILLS.map((bill) => ({ ...bill })),
    funds: FUNDS.map((fund) => ({ ...fund })),
    debts: DEBTS.map((debt) => ({ ...debt })),
    extraDebt: 400,
    stress: { ...STRESS_DEFAULTS },
    appliedMoves: [],
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return seedState();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.txs) || !Array.isArray(parsed.envelopes)) return seedState();
    if (!Array.isArray(parsed.appliedMoves)) parsed.appliedMoves = [];
    // Old exports predate the stress fields: fill them from the defaults
    // so the Stress Test never reads an undefined shock or scenario.
    parsed.stress = { ...STRESS_DEFAULTS, ...(parsed.stress || {}) };
    parsed.stress.rescue = { ...STRESS_DEFAULTS.rescue, ...((parsed.stress || {}).rescue || {}) };
    if (typeof parsed.stress.rentUp !== 'number') parsed.stress.rentUp = 0;
    if (typeof parsed.stress.preset !== 'string') parsed.stress.preset = 'planning';
    if (typeof parsed.extraDebt !== 'number') parsed.extraDebt = 400;
    return parsed;
  } catch {
    return seedState();
  }
}

let state = loadState();
let render = () => {};

export function getState() {
  return state;
}

export function onRender(fn) {
  render = fn;
}

export function saveState() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Private mode or a full store: the page still works for the session.
  }
}

export function update(fn) {
  fn(state);
  saveState();
  render();
}

export function resetDemo() {
  state = seedState();
  saveState();
  render();
}

export function exportJson() {
  return JSON.stringify(state, null, 2);
}

export function importJson(text) {
  const parsed = JSON.parse(text);
  if (!Array.isArray(parsed.txs) || !Array.isArray(parsed.envelopes)) {
    throw new Error('That file is not an Alabaster budget.');
  }
  if (!Array.isArray(parsed.appliedMoves)) parsed.appliedMoves = [];
  parsed.stress = { ...STRESS_DEFAULTS, ...(parsed.stress || {}) };
  parsed.stress.rescue = { ...STRESS_DEFAULTS.rescue, ...((parsed.stress || {}).rescue || {}) };
  if (typeof parsed.stress.rentUp !== 'number') parsed.stress.rentUp = 0;
  if (typeof parsed.stress.preset !== 'string') parsed.stress.preset = 'planning';
  if (typeof parsed.extraDebt !== 'number') parsed.extraDebt = 400;
  state = parsed;
  saveState();
  render();
}
