// Stress test — what-if the month goes wrong. Three sliders, one honest
// answer: how many months the emergency fund keeps the household afloat.
import { money } from '../format.js';
import { getState, update } from '../store.js';
import { stressRunway } from '../calc.js';

function verdictText(result) {
  if (result.verdict === 'growing') return 'Even after the shock, income still covers the plan — the emergency fund keeps growing.';
  if (result.verdict === 'comfortable') return 'Tight, but the emergency fund covers six months or more at the new pace.';
  if (result.verdict === 'tight') return 'Three to six months of cover. Cut a want first — dining and fun free $380 a month.';
  return 'Under three months of cover. This is the scenario the emergency fund exists for — pause the extra debt payment first.';
}

export function html() {
  const state = getState();
  const s = state.stress;
  const result = stressRunway(s, state.envelopes);
  const runway = result.months === Infinity ? '12+' : result.months.toFixed(1);
  const runwayClass = result.verdict === 'critical' ? 'over' : result.verdict === 'tight' ? 'warn' : 'left';
  const barWidth = result.months === Infinity ? 100 : Math.min(100, (result.months / 12) * 100);

  const slider = (id, label, value, max, step, display) => `
    <label class="slider-label">${label}: <strong>${display}</strong>
      <input id="${id}" type="range" min="0" max="${max}" step="${step}" value="${value}">
    </label>`;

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
      <div class="stress-nums">
        <p><span>Income after the cut</span><strong>${money(result.income)}</strong></p>
        <p><span>Spending after inflation</span><strong>${money(result.spending)}</strong></p>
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
  </div>`;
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
      update((state) => { state.stress = { ...preset }; });
    });
  });
  const watch = (id, key, scale) => {
    root.querySelector(id).addEventListener('input', (event) => {
      const value = Number(event.target.value) * scale;
      update((state) => { state.stress[key] = value; });
    });
  };
  watch('#shock-income', 'incomeShock', 1);
  watch('#shock-inflation', 'inflation', 1);
  watch('#shock-oneoff', 'oneOff', 1);
}
