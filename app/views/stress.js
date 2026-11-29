// Stress test — what-if the month goes wrong. Three sliders, three
// 1-click scenarios, one honest answer: how many months the emergency
// fund keeps the household afloat, what cutting the wants buys, and what
// pausing the extra debt payment costs on the payoff schedule.
import { money } from '../format.js';
import { getState, update } from '../store.js';
import { stressRunway, payoffPlan } from '../calc.js';
import { STRESS_DEFAULTS } from '../data.js';

function verdictText(result) {
  if (result.verdict === 'growing') return 'Even after the shock, income still covers the plan — the emergency fund keeps growing.';
  if (result.verdict === 'comfortable') return 'Tight, but the emergency fund covers six months or more at the new pace.';
  if (result.verdict === 'tight') return 'Three to six months of cover. Cut a want first — dining and fun free $380 a month.';
  return 'Under three months of cover. This is the scenario the emergency fund exists for — pause the extra debt payment first.';
}

// 1-click scenarios: each one is a named, realistic shock with the exact
// slider values it sets, so the numbers below are its numbers, not a vibe.
const SCENARIOS = {
  freelance: {
    label: 'Lose freelance $1,200',
    incomeShock: 1200 / 6400, inflation: 0.05, oneOff: 500, rentUp: 0,
    note: 'Tom’s weekend joinery dries up, prices rise 5%, and the car needs a $500 repair.',
  },
  rent: {
    label: 'Rent rises $250',
    incomeShock: 0, inflation: 0.05, oneOff: 1000, rentUp: 250,
    note: 'The landlord raises Maple Court by $250 and moving costs $1,000 — the fund still grows, but the $540 surplus is nearly gone.',
  },
  emergency: {
    label: '$3,000 emergency',
    incomeShock: 0.2, inflation: 0.08, oneOff: 3000, rentUp: 0,
    note: 'A $3,000 repair lands in the same month as the 20% pay cut — the planning case, plus the bill.',
  },
};

function runwayLabel(months) {
  return months === Infinity ? '12+' : months.toFixed(1);
}

// Base vs scenario, two bar pairs in pure SVG: emergency-fund runway and
// debt-free months. Values are printed on the bars, not hidden in a hover.
function scenarioChart(baseRunway, scenRunway, debtNow, debtPaused) {
  const w = 520;
  const row = (y, label, base, scen, baseText, scenText, scale, baseColor, scenColor) => {
    const bw = (v) => Math.max(3, Math.min(1, (v === Infinity ? scale : v) / scale) * 300);
    return `<text x="0" y="${y + 4}" font-size="11" font-weight="700" fill="#1c1b1a">${label}</text>`
      + `<text x="104" y="${y - 8}" font-size="10" fill="#6b655c">No shock</text><rect x="104" y="${y}" width="${bw(base).toFixed(0)}" height="12" rx="3" fill="${baseColor}"/><text x="${(112 + bw(base)).toFixed(0)}" y="${y + 10}" font-size="11" fill="#1c1b1a">${baseText}</text>`
      + `<text x="104" y="${y + 22}" font-size="10" fill="#6b655c">Scenario</text><rect x="104" y="${y + 30}" width="${bw(scen).toFixed(0)}" height="12" rx="3" fill="${scenColor}"/><text x="${(112 + bw(scen)).toFixed(0)}" y="${y + 40}" font-size="11" fill="#1c1b1a">${scenText}</text>`;
  };
  return `<svg viewBox="0 0 ${w} 124" role="img" aria-label="Base case versus scenario" style="width:100%;height:auto;display:block">`
    + row(18, 'Runway', baseRunway, scenRunway, runwayLabel(baseRunway) + ' mo', runwayLabel(scenRunway) + ' mo', 12, '#0f766e', '#b45309')
    + row(76, 'Debt-free', debtNow.months, debtPaused.months, debtNow.months + ' mo', debtPaused.months + ' mo', 60, '#0f766e', '#b91c1c')
    + `</svg>`;
}

export function html() {
  const state = getState();
  const s = { ...STRESS_DEFAULTS, ...state.stress };
  const result = stressRunway(s, state.envelopes);
  const runway = runwayLabel(result.months);
  const runwayClass = result.verdict === 'critical' ? 'over' : result.verdict === 'tight' ? 'warn' : 'left';
  const barWidth = result.months === Infinity ? 100 : Math.min(100, (result.months / 12) * 100);

  const slider = (id, label, value, max, step, display) => `
    <label class="slider-label">${label}: <strong>${display}</strong>
      <input id="${id}" type="range" min="0" max="${max}" step="${step}" value="${value}">
    </label>`;

  // The scenario, in numbers: base case (no shock) against the current
  // settings, the runway after cutting dining + fun ($380 a month), and
  // the payoff schedule with the extra payment kept vs paused.
  const base = stressRunway({ incomeShock: 0, inflation: 0, oneOff: 0, rentUp: 0 }, state.envelopes);
  const cutEnvs = state.envelopes.map((e) => (e.id === 'dining' || e.id === 'fun' ? { ...e, budget: 0 } : e));
  const cut = stressRunway(s, cutEnvs);
  const debtNow = payoffPlan('avalanche', state.extraDebt, state.debts);
  const debtPaused = payoffPlan('avalanche', 0, state.debts);
  const scen = s.scenario ? SCENARIOS[s.scenario] : null;

  return `
  <section class="page-head">
    <div>
      <p class="eyebrow">Stress test · What-if planner</p>
      <h1>What if the month goes wrong?</h1>
      <p class="lede">Drag the shocks and watch the emergency fund answer in months — not in adjectives.</p>
    </div>
    <div class="ready-card">
      <p class="label">Emergency fund runway</p>
      <p class="ready-amount ${runwayClass}">${runway} <span class="runway-unit">months</span></p>
      <p class="muted">Fund holds $8,400 · ${result.reserve < 0 ? 'the one-off alone exceeds it' : money(Math.max(0, result.reserve)) + ' left after the one-off'}</p>
    </div>
  </section>

  <div class="two-col">
    <section class="card">
      <div class="card-head"><h2>The shocks</h2></div>
      ${slider('shock-income', 'Pay cut', s.incomeShock, 0.5, 0.05, Math.round(s.incomeShock * 100) + '% less income')}
      ${slider('shock-inflation', 'Prices rise', s.inflation, 0.2, 0.02, '+' + Math.round(s.inflation * 100) + '% on spending')}
      ${slider('shock-oneoff', 'One-off emergency', s.oneOff, 5000, 250, money(s.oneOff))}
      <p class="muted">Defaults are the Mercer plan's own planning case: a 20% pay cut, 8% dearer shopping, a $1,500 repair.</p>
      <div class="preset-row">
        <button class="btn-small" data-preset="planning">Planning case</button>
        <button class="btn-small" data-preset="jobloss">Job loss</button>
        <button class="btn-small" data-preset="mild">Mild squeeze</button>
      </div>
      <h3 class="subhead">One-click scenarios</h3>
      <div class="preset-row">
        ${Object.entries(SCENARIOS).map(([id, sc]) => `<button class="btn-small scenario-btn" data-scenario="${id}" aria-pressed="${s.scenario === id}">${sc.label}</button>`).join('')}
        <button class="btn-small" data-scenario="clear">Clear scenario</button>
      </div>
      ${scen ? `<p class="muted">${scen.note}</p>` : ''}
      <div class="stress-nums">
        <p><span>Income after the cut</span><strong>${money(result.income)}</strong></p>
        <p><span>Spending after inflation</span><strong>${money(result.spending)}</strong></p>
        ${s.rentUp > 0 ? `<p><span>Rent rise, in spending</span><strong>${money(s.rentUp)} / mo</strong></p>` : ''}
        <p><span>Monthly gap</span><strong class="${result.net < 0 ? 'over' : 'left'}">${result.net < 0 ? money(result.net) + ' short' : '+' + money(result.net) + ' ahead'}</strong></p>
      </div>
    </section>

    <section class="card">
      <div class="card-head"><h2>How long the fund lasts</h2></div>
      <span class="bar big-bar"><span style="width:${barWidth.toFixed(0)}%;background:${result.verdict === 'critical' ? '#b91c1c' : result.verdict === 'tight' ? '#b45309' : '#0f766e'}"></span></span>
      <p class="runway-scale"><span>0 mo</span><span>6 mo — the household target</span><span>12 mo</span></p>
      <p class="verdict">${verdictText(result)}</p>
      <h3 class="subhead">If the runway is short, in this order:</h3>
      <ol class="moves-list">
        <li>Pause the $400 extra debt payment — the minimums still get paid.</li>
        <li>Cut dining ($240) and fun ($140) to the bone: $380 a month freed.</li>
        <li>Only then touch the sinking funds — they are named jobs, not spare cash.</li>
      </ol>
      <p class="muted">The fund is $8,400 of a $12,000 goal. At $400 a month it is full in 9 months — before the car fund needs its first dollar.</p>
    </section>
  </div>

  <section class="card">
    <div class="card-head"><h2>${scen ? `Scenario: ${scen.label}` : 'Base case vs this scenario'}</h2><span class="tag">Runway · debt-free</span></div>
    ${scenarioChart(base.months, result.months, debtNow, debtPaused)}
    <div class="stress-nums">
      <p><span>Runway, no shock</span><strong>${runwayLabel(base.months)} months</strong></p>
      <p><span>Runway, this scenario</span><strong>${runway} months</strong></p>
      <p><span>Runway after cutting dining + fun ($380/mo)</span><strong>${cut.months === Infinity ? 'growing' : runwayLabel(cut.months) + ' months'}</strong></p>
      <p><span>Debt-free, extra $${state.extraDebt}/mo kept</span><strong>${debtNow.months} months · ${money(debtNow.interest)} interest</strong></p>
      <p><span>Debt-free, extra payment paused</span><strong>${debtPaused.months} months · ${money(debtPaused.interest)} interest</strong></p>
    </div>
  </section>`;
}

const PRESETS = {
  planning: { incomeShock: 0.2, inflation: 0.08, oneOff: 1500 },
  jobloss: { incomeShock: 0.5, inflation: 0.08, oneOff: 1500 },
  mild: { incomeShock: 0.1, inflation: 0.04, oneOff: 500 },
};

export function bind(root) {
  root.querySelectorAll('[data-preset]').forEach((button) => {
    button.addEventListener('click', () => {
      const preset = PRESETS[button.dataset.preset];
      update((state) => { state.stress = { ...STRESS_DEFAULTS, ...preset, scenario: null }; });
    });
  });
  root.querySelectorAll('[data-scenario]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = button.dataset.scenario;
      update((state) => {
        if (id === 'clear') {
          state.stress = { ...STRESS_DEFAULTS, ...PRESETS.planning, scenario: null };
        } else {
          const sc = SCENARIOS[id];
          state.stress = { ...STRESS_DEFAULTS, incomeShock: sc.incomeShock, inflation: sc.inflation, oneOff: sc.oneOff, rentUp: sc.rentUp, scenario: id };
        }
      });
    });
  });
  const watch = (id, key, scale) => {
    root.querySelector(id).addEventListener('input', (event) => {
      const value = Number(event.target.value) * scale;
      update((state) => { state.stress[key] = value; state.stress.scenario = null; });
    });
  };
  watch('#shock-income', 'incomeShock', 1);
  watch('#shock-inflation', 'inflation', 1);
  watch('#shock-oneoff', 'oneOff', 1);
}
