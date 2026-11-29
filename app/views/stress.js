// Stress test — what-if the month goes wrong. Three sliders, one unified
// preset group, three survival toggles, one honest answer: how many months
// the emergency fund keeps the household afloat, with every term of the
// monthly gap printed so the arithmetic can be checked, not trusted.
import { money } from '../format.js';
import { getState, update } from '../store.js';
import { stressRunway, stressWithRescue, payoffPlan } from '../calc.js';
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

const PRESETS = {
  planning: { label: 'Planning case', incomeShock: 0.2, inflation: 0.08, oneOff: 1500 },
  jobloss: { label: 'Job loss', incomeShock: 0.5, inflation: 0.08, oneOff: 1500 },
  mild: { label: 'Mild squeeze', incomeShock: 0.1, inflation: 0.04, oneOff: 500 },
};

function runwayLabel(months) {
  return months === Infinity ? '12+' : months.toFixed(1);
}

// Base vs scenario, two compact bar pairs in plain HTML/CSS: emergency-fund
// runway and debt-free months. Locked proportions (12 px bars, 12–13 px
// text), values printed beside the bars — the whole card fits one screen.
function compareChart(baseRunway, scenRunway, debtKeptMonths, debtScenMonths) {
  // The Debt-free Scenario bar is red ONLY when the scenario actually
  // stretches the payoff (e.g. pausing the $400 extra: 16 → 59 mo). When
  // it matches No shock (16 vs 16 mo) it stays teal — red would read as a
  // loss that is not there.
  const debtScenColor = debtScenMonths > debtKeptMonths ? '#b91c1c' : '#0f766e';
  const pair = (label, baseText, scenText, baseVal, scenVal, scale, baseColor, scenColor) => {
    const w = (v) => Math.max(2, Math.min(100, (v === Infinity ? scale : v) / scale * 100));
    const row = (who, text, val, color) => `<div class="cmp-row"><span class="cmp-who">${who}</span><span class="cmp-track"><span class="cmp-fill" style="width:${w(val).toFixed(0)}%;background:${color}"></span></span><span class="cmp-val">${text}</span></div>`;
    return `<div class="cmp-metric"><span class="cmp-label">${label}</span><div class="cmp-bars">${row('No shock', baseText, baseVal, baseColor)}${row('Scenario', scenText, scenVal, scenColor)}</div></div>`;
  };
  return `<div class="compare-chart">${pair('Runway', runwayLabel(baseRunway) + ' mo', runwayLabel(scenRunway) + ' mo', baseRunway, scenRunway, 12, '#0f766e', '#b45309')}${pair('Debt-free', debtKeptMonths + ' mo', debtScenMonths + ' mo', debtKeptMonths, debtScenMonths, 60, '#0f766e', debtScenColor)}</div>`;
}

export function html() {
  const state = getState();
  const s = { ...STRESS_DEFAULTS, ...state.stress, rescue: { ...STRESS_DEFAULTS.rescue, ...(state.stress.rescue || {}) } };
  const rescue = s.rescue;
  const emergencyFund = state.funds.find((f) => f.id === 'emergency');
  const fundMonthsLeft = Math.ceil((emergencyFund.goal - emergencyFund.saved) / emergencyFund.add);
  const result = stressWithRescue(s, state.envelopes, rescue, state.funds);
  const runway = runwayLabel(result.months);
  const runwayClass = result.verdict === 'critical' ? 'over' : result.verdict === 'tight' ? 'warn' : 'left';
  const barWidth = result.months === Infinity ? 100 : Math.min(100, (result.months / 12) * 100);

  const slider = (id, label, value, max, step, display) => `
    <label class="slider-label">${label}: <strong>${display}</strong>
      <input id="${id}" type="range" min="0" max="${max}" step="${step}" value="${value}">
    </label>`;

  // The scenario, in numbers: base case (no shock) against the current
  // settings, and the payoff schedule with the extra payment kept vs
  // paused — the paused figure is what the rescue toggle actually buys.
  const base = stressRunway({ incomeShock: 0, inflation: 0, oneOff: 0, rentUp: 0 }, state.envelopes, 0, state.funds);
  const debtKept = payoffPlan('avalanche', state.extraDebt, state.debts);
  const debtPaused = payoffPlan('avalanche', 0, state.debts);
  const debtScen = payoffPlan('avalanche', rescue.pauseExtra ? 0 : state.extraDebt, state.debts);
  const scen = s.scenario ? SCENARIOS[s.scenario] : null;

  const presetBtn = (id, label, pressed) => `<button class="btn-small" data-preset="${id}" aria-pressed="${pressed}">${label}</button>`;
  const scenarioBtn = (id, label, pressed) => `<button class="btn-small scenario-btn" data-scenario="${id}" aria-pressed="${pressed}">${label}</button>`;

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
      <p class="muted">Fund holds ${money(emergencyFund.saved)} · ${result.reserve < 0 ? 'the one-off alone exceeds it' : money(Math.max(0, result.reserve)) + ' left after the one-off'}</p>
    </div>
  </section>

  <div class="two-col">
    <section class="card">
      <div class="card-head"><h2>The shocks</h2></div>
      ${slider('shock-income', 'Pay cut', s.incomeShock, 0.5, 0.05, Math.round(s.incomeShock * 100) + '% less income')}
      ${slider('shock-inflation', 'Prices rise', s.inflation, 0.2, 0.02, '+' + Math.round(s.inflation * 100) + '% on spending')}
      ${slider('shock-oneoff', 'One-off emergency', s.oneOff, 5000, 250, money(s.oneOff))}
      <p class="muted">Defaults are the Mercer plan's own planning case: a 20% pay cut, 8% dearer shopping, a $1,500 repair.</p>
      <h3 class="subhead">Presets — one tap, the whole shock changes</h3>
      <div class="preset-row" role="group" aria-label="Stress presets">
        ${Object.entries(PRESETS).map(([id, p]) => presetBtn(id, p.label, s.preset === id && !s.scenario)).join('')}
        ${Object.entries(SCENARIOS).map(([id, sc]) => scenarioBtn(id, sc.label, s.scenario === id)).join('')}
        <button class="btn-small" data-scenario="clear">Clear scenario</button>
      </div>
      ${scen ? `<p class="muted">${scen.note}</p>` : ''}
      <div class="stress-nums">
        <p><span>Income after the cut</span><strong>${money(result.income)}</strong></p>
        <p><span>Spending after inflation</span><strong>${money(result.spending)}</strong></p>
        ${s.rentUp > 0 ? `<p><span>Rent rise, in spending</span><strong>${money(s.rentUp)} / mo</strong></p>` : ''}
        <p><span>Future commitments (savings &amp; extra debt)</span><strong>${money(result.future)}</strong></p>
        <p><span>Monthly gap</span><strong class="${result.net < 0 ? 'over' : 'left'}">${result.net < 0 ? money(result.net) + ' short' : '+' + money(result.net) + ' ahead'}</strong></p>
      </div>
    </section>

    <section class="card">
      <div class="card-head"><h2>How long the fund lasts</h2></div>
      <span class="bar big-bar"><span style="width:${barWidth.toFixed(0)}%;background:${result.verdict === 'critical' ? '#b91c1c' : result.verdict === 'tight' ? '#b45309' : '#0f766e'}"></span></span>
      <p class="runway-scale"><span>0 mo</span><span>6 mo — the household target</span><span>12 mo</span></p>
      <p class="verdict">${verdictText(result)}</p>
      <h3 class="subhead">If the runway is short, tick a step — in this order:</h3>
      <label class="rescue"><input type="checkbox" data-rescue="pauseExtra" ${rescue.pauseExtra ? 'checked' : ''}> Pause the $400 extra debt payment <span class="muted">— frees $400/mo, payoff stretches to 59 months</span></label>
      <label class="rescue"><input type="checkbox" data-rescue="cutDiningFun" ${rescue.cutDiningFun ? 'checked' : ''}> Cut dining ($240) and fun ($140) to the bone <span class="muted">— frees $380/mo</span></label>
      <label class="rescue"><input type="checkbox" data-rescue="pauseSinking" ${rescue.pauseSinking ? 'checked' : ''}> Pause the $360 sinking funds <span class="muted">— frees $360/mo</span></label>
      <p class="muted">The fund is ${money(emergencyFund.saved)} of a ${money(emergencyFund.goal)} goal. At ${money(emergencyFund.add)} a month it is full in ${fundMonthsLeft} months — before the car fund needs its first dollar.</p>
    </section>
  </div>

  <section class="card compare-card">
    <div class="card-head"><h2>${scen ? `Scenario: ${scen.label}` : 'Base case vs this scenario'}</h2><span class="tag">Runway · debt-free</span></div>
    ${compareChart(base.months, result.months, debtKept.months, debtScen.months)}
    <div class="stress-nums nums-grid">
      <p><span>Runway, no shock</span><strong>${runwayLabel(base.months)} months</strong></p>
      <p><span>Runway, this scenario</span><strong>${runway} months</strong></p>
      <p><span>Debt-free, extra $${state.extraDebt}/mo kept</span><strong>${debtKept.months} months · ${money(debtKept.interest)} interest</strong></p>
      <p><span>Debt-free, extra payment paused</span><strong>${debtPaused.months} months · ${money(debtPaused.interest)} interest</strong></p>
    </div>
  </section>`;
}

export function bind(root) {
  root.querySelectorAll('[data-preset]').forEach((button) => {
    button.addEventListener('click', () => {
      const preset = PRESETS[button.dataset.preset];
      // A preset is the whole shock, exactly: rescue toggles reset with it.
      update((state) => { state.stress = { ...STRESS_DEFAULTS, ...preset, scenario: null, preset: button.dataset.preset }; });
    });
  });
  root.querySelectorAll('[data-scenario]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = button.dataset.scenario;
      update((state) => {
        if (id === 'clear') {
          state.stress = { ...STRESS_DEFAULTS, ...PRESETS.planning, scenario: null, preset: 'planning' };
        } else {
          const sc = SCENARIOS[id];
          state.stress = { ...STRESS_DEFAULTS, incomeShock: sc.incomeShock, inflation: sc.inflation, oneOff: sc.oneOff, rentUp: sc.rentUp, scenario: id, preset: id };
        }
      });
    });
  });
  root.querySelectorAll('[data-rescue]').forEach((box) => {
    box.addEventListener('change', () => {
      const key = box.dataset.rescue;
      update((state) => {
        if (!state.stress.rescue) state.stress.rescue = { ...STRESS_DEFAULTS.rescue };
        state.stress.rescue[key] = box.checked;
      });
    });
  });
  const watch = (id, key, scale) => {
    root.querySelector(id).addEventListener('input', (event) => {
      const value = Number(event.target.value) * scale;
      update((state) => { state.stress[key] = value; state.stress.scenario = null; state.stress.preset = null; });
    });
  };
  watch('#shock-income', 'incomeShock', 1);
  watch('#shock-inflation', 'inflation', 1);
  watch('#shock-oneoff', 'oneOff', 1);
}
