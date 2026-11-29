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
  // Every number is printed on the chart itself: the value above each bar,
  // thin gridlines, and a dashed average-spending line — nothing here
  // needs a hover to be read.
  const width = 520;
  const height = 112;
  const pad = 8;
  const top = 12; // room for the value labels above the tallest bar
  const base = height - 22; // x labels sit below this line
  const max = Math.max(...months.map((m) => Math.max(m.income, m.spent)), 1);
  const avg = months.reduce((s, m) => s + m.spent, 0) / months.length;
  const barH = (v) => (v / max) * (base - top);
  const yFor = (v) => base - barH(v);
  const groupWidth = (width - pad * 2) / months.length;
  const barWidth = Math.min(34, (groupWidth - 28) / 2);
  let grid = '';
  for (const tick of [0, 2000, 4000, 6000]) {
    const gy = yFor(tick);
    grid += `<line x1="${pad}" y1="${gy.toFixed(1)}" x2="${width - pad}" y2="${gy.toFixed(1)}" stroke="#eee9df" stroke-width="1"/>`;
    // No "$4,000" label: the average line sits ~1 px from it and its own
    // "avg $4,098" label takes that spot instead.
    if (tick > 0 && tick !== 4000) grid += `<text x="${pad + 1}" y="${(gy - 2).toFixed(1)}" font-size="9" fill="#b0a898">$${tick.toLocaleString()}</text>`;
  }
  const avgY = yFor(avg);
  // The label sits 7 px above its line: at 3 px the "g" descender touched
  // the dashes (caught at 2x zoom, cycle 1).
  grid += `<line x1="${pad}" y1="${avgY.toFixed(1)}" x2="${width - pad}" y2="${avgY.toFixed(1)}" stroke="#b45309" stroke-width="1" stroke-dasharray="4 3"/><text x="${pad + 1}" y="${(avgY - 7).toFixed(1)}" font-size="10" fill="#b45309">avg $${Math.round(avg).toLocaleString()}</text>`;
  let groups = '';
  months.forEach((m, i) => {
    const x = pad + i * groupWidth + (groupWidth - barWidth * 2 - 8) / 2;
    const cx = x + barWidth + 4;
    const incomeH = barH(m.income);
    const spentH = barH(m.spent);
    const name = MONTH_SHORT[Number(m.month.slice(5)) - 1];
    groups += `<g class="trend-month" tabindex="0" data-month="${name}" data-income="${m.income}" data-spent="${m.spent}" data-cx="${cx.toFixed(1)}" data-cy="2" role="button" aria-label="${name}: income ${money(m.income)}, spending ${money(m.spent)}"><rect x="${(pad + i * groupWidth).toFixed(1)}" y="0" width="${groupWidth.toFixed(1)}" height="${height - 22}" fill="transparent"/><text x="${(x + barWidth / 2).toFixed(1)}" y="${(yFor(m.income) - 3).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#0f766e">$${Math.round(m.income).toLocaleString()}</text><text x="${(x + barWidth * 1.5 + 8).toFixed(1)}" y="${(yFor(m.spent) - 3).toFixed(1)}" text-anchor="middle" font-size="10" fill="#6b655c">$${Math.round(m.spent).toLocaleString()}</text><rect x="${x.toFixed(1)}" y="${yFor(m.income).toFixed(1)}" width="${barWidth}" height="${incomeH.toFixed(1)}" rx="3" fill="#0f766e"/><rect x="${(x + barWidth + 8).toFixed(1)}" y="${yFor(m.spent).toFixed(1)}" width="${barWidth}" height="${spentH.toFixed(1)}" rx="3" fill="#d8cfc0"/><text x="${(x + barWidth).toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="11" fill="#6b655c">${name} · $${Math.round(m.spent).toLocaleString()}</text></g>`;
  });
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Income and spending by month" style="width:100%;height:auto;display:block">${grid}${groups}${tipBox('trend-tip', 182, 26, [''])}</svg>`;
}

export function payoffChart(points, callout) {
  // points: [{month:0, snowball:8250, avalanche:8250}, ...] balances over time.
  // callout: a short annotation printed on the chart itself, e.g.
  // "Save $265.60 · Debt-free mo 16".
  const width = 520;
  const height = 150;
  const left = 46;
  const maxBalance = Math.max(...points.map((p) => Math.max(p.snowball, p.avalanche)), 1);
  const maxMonth = Math.max(...points.map((p) => p.month), 1);
  const x = (month) => left + (month / maxMonth) * (width - left - 10);
  const y = (balance) => 8 + (1 - balance / maxBalance) * (height - 30);
  const line = (key) => points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.month).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ');
  // A thin shaded sliver in the gap between the two curves — the visual
  // proof that the avalanche line sits below the snowball line.
  const area = `${line('snowball')} ${points.slice().reverse().map((p) => `L${x(p.month).toFixed(1)},${y(p.avalanche).toFixed(1)}`).join(' ')} Z`;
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
  // The "$ owed" label sits at the start of the curve (Month 0), down by
  // the axis where the lines have already fallen away; the callout takes
  // the free top-right corner instead.
  const calloutSvg = callout
    ? `<g><rect x="${width - 216}" y="12" width="206" height="18" rx="9" fill="#eef5f3"/><text x="${width - 16}" y="25" text-anchor="end" font-size="11" font-weight="700" fill="#0f766e">${callout}</text></g>`
    : '';
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Debt balance over time" style="width:100%;height:auto;display:block">${grid}<line x1="${left}" y1="${height - 22}" x2="${width - 10}" y2="${height - 22}" stroke="#e3ddd2" stroke-width="1"/><path d="${area}" fill="#0f766e" fill-opacity="0.08" stroke="none"/><path d="${line('snowball')}" fill="none" stroke="#b45309" stroke-width="2.5"/><path d="${line('avalanche')}" fill="none" stroke="#0f766e" stroke-width="2.5"/>${xticks}<text x="${left}" y="${height - 28}" font-size="11" fill="#6b655c">Month 0 · $${Math.round(maxBalance).toLocaleString()} owed</text>${calloutSvg}${slices}${tipBox('payoff-tip', 196, 54, ['', '', ''])}</svg>`;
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
