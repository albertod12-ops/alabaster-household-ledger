// Inline SVG charts. No library, no canvas, no network: each function
// returns an SVG string the views drop into the page.
//
// Tooltips are real SVG groups in the DOM (one per chart, positioned by
// bindChartTips), not <title> elements: hovering, tapping or focusing a
// bar group / curve slice shows the numbers for that month.

import { money } from './format.js';

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function tipBox(id, width, height, lines) {
  const texts = lines
    .map((_, i) => `<text x="10" y="${13 + i * 14}" font-size="11" fill="#faf7f1"></text>`)
    .join('');
  return `<g id="${id}" class="chart-tip-box" data-w="${width}" visibility="hidden"><rect width="${width}" height="${height}" rx="6" fill="#1c1b1a"/><g font-family="-apple-system, 'Segoe UI', sans-serif">${texts}</g></g>`;
}

export function trendChart(months) {
  // months: [{month:'2026-09', spent:3986.9}, ...] plus income per month.
  const width = 520;
  const height = 118;
  const pad = 8;
  const max = Math.max(...months.map((m) => Math.max(m.income, m.spent)), 1);
  const groupWidth = (width - pad * 2) / months.length;
  const barWidth = Math.min(34, (groupWidth - 28) / 2);
  let groups = '';
  months.forEach((m, i) => {
    const x = pad + i * groupWidth + (groupWidth - barWidth * 2 - 8) / 2;
    const cx = x + barWidth + 4;
    const incomeH = (m.income / max) * (height - 34);
    const spentH = (m.spent / max) * (height - 34);
    const name = MONTH_SHORT[Number(m.month.slice(5)) - 1];
    groups += `<g class="trend-month" tabindex="0" data-month="${name}" data-income="${m.income}" data-spent="${m.spent}" data-cx="${cx.toFixed(1)}" data-cy="2" role="button" aria-label="${name}: income ${money(m.income)}, spending ${money(m.spent)}"><rect x="${(pad + i * groupWidth).toFixed(1)}" y="0" width="${groupWidth.toFixed(1)}" height="${height - 22}" fill="transparent"/><rect x="${x.toFixed(1)}" y="${(height - 22 - incomeH).toFixed(1)}" width="${barWidth}" height="${incomeH.toFixed(1)}" rx="3" fill="#0f766e"/><rect x="${(x + barWidth + 8).toFixed(1)}" y="${(height - 22 - spentH).toFixed(1)}" width="${barWidth}" height="${spentH.toFixed(1)}" rx="3" fill="#d8cfc0"/><text x="${(x + barWidth).toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="11" fill="#6b655c">${name} · $${Math.round(m.spent).toLocaleString()}</text></g>`;
  });
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Income and spending by month" style="width:100%;height:auto;display:block">${groups}${tipBox('trend-tip', 182, 26, [''])}</svg>`;
}

export function payoffChart(points) {
  // points: [{month:0, snowball:8250, avalanche:8250}, ...] balances over time.
  const width = 520;
  const height = 150;
  const left = 46;
  const maxBalance = Math.max(...points.map((p) => Math.max(p.snowball, p.avalanche)), 1);
  const maxMonth = Math.max(...points.map((p) => p.month), 1);
  const x = (month) => left + (month / maxMonth) * (width - left - 10);
  const y = (balance) => 8 + (1 - balance / maxBalance) * (height - 30);
  const line = (key) => points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.month).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ');
  // Y axis: $0–$8,000 gridlines with labels; X axis: a tick every 4 months.
  let grid = '';
  for (let tick = 0; tick <= 8000; tick += 2000) {
    const gy = y(tick);
    grid += `<line x1="${left}" y1="${gy.toFixed(1)}" x2="${width - 10}" y2="${gy.toFixed(1)}" stroke="#eee9df" stroke-width="1"/><text x="${left - 6}" y="${(gy + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="#6b655c">$${tick.toLocaleString()}</text>`;
  }
  let xticks = '';
  for (let tick = 0; tick <= maxMonth; tick += 4) {
    xticks += `<line x1="${x(tick).toFixed(1)}" y1="${height - 22}" x2="${x(tick).toFixed(1)}" y2="${height - 18}" stroke="#e3ddd2" stroke-width="1"/><text x="${x(tick).toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="11" fill="#6b655c">${tick}</text>`;
  }
  // One transparent slice per month: hovering / tapping it shows both
  // balances for that month in the comparison tooltip.
  const sliceW = (width - left - 10) / maxMonth;
  let slices = '';
  for (const p of points) {
    slices += `<rect class="payoff-slice" tabindex="0" x="${(x(p.month) - sliceW / 2).toFixed(1)}" y="0" width="${sliceW.toFixed(1)}" height="${height - 22}" fill="transparent" data-month="${p.month}" data-snow="${Math.round(p.snowball)}" data-aval="${Math.round(p.avalanche)}" data-cx="${x(p.month).toFixed(1)}" data-cy="2" role="button" aria-label="Month ${p.month}: snowball ${money(p.snowball)}, avalanche ${money(p.avalanche)}"/>`;
  }
  // The "$ owed" label sits top-right, clear of the lines that start top-left.
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Debt balance over time" style="width:100%;height:auto;display:block">${grid}<line x1="${left}" y1="${height - 22}" x2="${width - 10}" y2="${height - 22}" stroke="#e3ddd2" stroke-width="1"/><path d="${line('snowball')}" fill="none" stroke="#b45309" stroke-width="2.5"/><path d="${line('avalanche')}" fill="none" stroke="#0f766e" stroke-width="2.5"/>${xticks}<text x="${width - 10}" y="18" text-anchor="end" font-size="11" fill="#6b655c">$${Math.round(maxBalance).toLocaleString()} owed</text>${slices}${tipBox('payoff-tip', 196, 54, ['', '', ''])}</svg>`;
}

export function gaugeBar(segments) {
  // segments: [{label, value, color}] drawn as one stacked bar, 100% wide.
  const total = segments.reduce((sum, s) => sum + s.value, 0) || 1;
  let x = 0;
  const cells = segments
    .map((s) => {
      const width = (s.value / total) * 100;
      const cell = `<span style="display:block;position:absolute;left:${x.toFixed(1)}%;width:${width.toFixed(1)}%;top:0;bottom:0;background:${s.color}"></span>`;
      x += width;
      return cell;
    })
    .join('');
  return `<div style="position:relative;height:12px;border-radius:6px;overflow:hidden;background:#ece7dd">${cells}</div>`;
}

// Wire one chart's tooltip: hovering, tapping or focusing a slice shows
// the tooltip box (already in the DOM, hidden); leaving hides it again.
// linesFor(el) returns the tooltip's text lines for that slice.
export function bindChartTips(root, selector, tipId, linesFor) {
  const tip = root.querySelector('#' + tipId);
  if (!tip) return;
  const boxW = Number(tip.dataset.w || 180);
  const show = (el) => {
    const lines = linesFor(el);
    const texts = tip.querySelectorAll('text');
    texts.forEach((t, i) => { t.textContent = lines[i] || ''; });
    const svg = el.closest('svg');
    const vbW = svg && svg.viewBox && svg.viewBox.baseVal ? svg.viewBox.baseVal.width : 520;
    const cx = Number(el.dataset.cx || 0);
    const cy = Number(el.dataset.cy || 0);
    const tx = Math.max(2, Math.min(cx - boxW / 2, vbW - boxW - 2));
    tip.setAttribute('transform', `translate(${tx.toFixed(1)},${cy})`);
    tip.setAttribute('visibility', 'visible');
  };
  const hide = () => tip.setAttribute('visibility', 'hidden');
  root.querySelectorAll(selector).forEach((el) => {
    el.addEventListener('mouseenter', () => show(el));
    el.addEventListener('mouseleave', hide);
    el.addEventListener('focus', () => show(el));
    el.addEventListener('blur', hide);
    el.addEventListener('click', () => {
      if (tip.getAttribute('visibility') === 'visible') hide();
      else show(el);
    });
  });
}
