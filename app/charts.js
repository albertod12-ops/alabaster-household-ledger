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
  // The average label sits in a thin paper pill ON its line — but centred
  // in the free gap between the September and October groups (x 143–209),
  // never at the left edge, where the September income bar would paint
  // over it (caught visually, cycle 1). The spent values are raised 8 px
  // above their bars, clear of the line entirely.
  const avgText = `avg $${Math.round(avg).toLocaleString()}`;
  grid += `<line x1="${pad}" y1="${avgY.toFixed(1)}" x2="${width - pad}" y2="${avgY.toFixed(1)}" stroke="#b45309" stroke-width="1" stroke-dasharray="4 3"/><rect class="avg-pill" x="143" y="${(avgY - 20).toFixed(1)}" width="66" height="16" rx="8" fill="#faf7f1" stroke="#b45309" stroke-width="0.75"/><text class="trend-avg" x="176" y="${(avgY - 8).toFixed(1)}" text-anchor="middle" font-size="10" fill="#b45309">${avgText}</text>`;
  let groups = '';
  months.forEach((m, i) => {
    const x = pad + i * groupWidth + (groupWidth - barWidth * 2 - 8) / 2;
    const cx = x + barWidth + 4;
    const incomeH = barH(m.income);
    const spentH = barH(m.spent);
    const name = MONTH_SHORT[Number(m.month.slice(5)) - 1];
    groups += `<g class="trend-month" tabindex="0" data-month="${name}" data-income="${m.income}" data-spent="${m.spent}" data-cx="${cx.toFixed(1)}" data-cy="2" role="button" aria-label="${name}: income ${money(m.income)}, spending ${money(m.spent)}"><rect x="${(pad + i * groupWidth).toFixed(1)}" y="0" width="${groupWidth.toFixed(1)}" height="${height - 22}" fill="transparent"/><text class="trend-value" x="${(x + barWidth / 2).toFixed(1)}" y="${(yFor(m.income) - 3).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#0f766e">$${Math.round(m.income).toLocaleString()}</text><text class="trend-value" x="${(x + barWidth * 1.5 + 8).toFixed(1)}" y="${(yFor(m.spent) - 8).toFixed(1)}" text-anchor="middle" font-size="10" fill="#6b655c">$${Math.round(m.spent).toLocaleString()}</text><rect x="${x.toFixed(1)}" y="${yFor(m.income).toFixed(1)}" width="${barWidth}" height="${incomeH.toFixed(1)}" rx="3" fill="#0f766e"/><rect x="${(x + barWidth + 8).toFixed(1)}" y="${yFor(m.spent).toFixed(1)}" width="${barWidth}" height="${spentH.toFixed(1)}" rx="3" fill="#d8cfc0"/><text class="trend-x" x="${(x + barWidth).toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="11" fill="#6b655c">${name}</text></g>`;
  });
  return `<svg class="trend-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Income and spending by month" style="width:100%;height:auto;display:block">${grid}${groups}${tipBox('trend-tip', 182, 26, [''])}</svg>`;
}

export function payoffChart(points, callout) {
  // points: [{month:0, snowball:8250, avalanche:8250}, ...] balances over time.
  // callout: a short annotation printed on the chart itself, e.g.
  // "Save $265.60 · Debt-free mo 16".
  const width = 520;
  const height = 150;
  const left = 46;
  const maxBalance = Math.max(...points.map((p) => Math.max(p.snowball, p.avalanche)), 1);
  // Y tops out at $9,000 so the curve's start ($8,250) sits inside the
  // top gridline instead of touching it.
  const yMax = 9000;
  const maxMonth = Math.max(...points.map((p) => p.month), 1);
  const x = (month) => left + (month / maxMonth) * (width - left - 10);
  const y = (balance) => 8 + (1 - balance / yMax) * (height - 30);
  const line = (key) => points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.month).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ');
  // A thin shaded sliver in the gap between the two curves — the visual
  // proof that the avalanche line sits below the snowball line.
  const area = `${line('snowball')} ${points.slice().reverse().map((p) => `L${x(p.month).toFixed(1)},${y(p.avalanche).toFixed(1)}`).join(' ')} Z`;
  // Y axis: $0–$9,000 gridlines with labels; X axis: a tick every 4 months.
  // No "$8,000" text label: the "Month 0 · $8,250 owed" annotation sits
  // on that row instead, and the two would crowd each other (caught
  // visually, cycle 1). The $8,000 gridline itself stays.
  let grid = '';
  for (const tick of [0, 2000, 4000, 6000, 8000, 9000]) {
    const gy = y(tick);
    grid += `<line x1="${left}" y1="${gy.toFixed(1)}" x2="${width - 10}" y2="${gy.toFixed(1)}" stroke="#eee9df" stroke-width="1"/>`;
    if (tick !== 8000) grid += `<text x="${left - 6}" y="${(gy + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="#6b655c">$${tick.toLocaleString()}</text>`;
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
  // The "$ owed" label sits at the curve's start point (Month 0, top
  // left), with a dot marker on the curve itself — not down by the $0
  // axis, where it read as a footnote. The callout keeps the top-right.
  // The label baseline sits 4 px ABOVE the start point, so its descenders
  // clear the curve near the start (8 px higher than the first draft,
  // which touched the line — caught visually, round 4).
  const startY = y(maxBalance);
  const startLabel = `<g><circle class="payoff-start-dot" cx="${x(0).toFixed(1)}" cy="${startY.toFixed(1)}" r="4" fill="#0f766e" stroke="#faf7f1" stroke-width="1.5"/><text x="${left + 10}" y="${(startY - 4).toFixed(1)}" font-size="11" font-weight="700" fill="#1c1b1a">Month 0 · $${Math.round(maxBalance).toLocaleString()} owed</text></g>`;
  const calloutSvg = callout
    ? `<g><rect x="${width - 216}" y="12" width="206" height="18" rx="9" fill="#eef5f3"/><text x="${width - 16}" y="25" text-anchor="end" font-size="11" font-weight="700" fill="#0f766e">${callout}</text></g>`
    : '';
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Debt balance over time" style="width:100%;height:auto;display:block">${grid}<line x1="${left}" y1="${height - 22}" x2="${width - 10}" y2="${height - 22}" stroke="#e3ddd2" stroke-width="1"/><path d="${area}" fill="#0f766e" fill-opacity="0.08" stroke="none"/><path d="${line('snowball')}" fill="none" stroke="#b45309" stroke-width="2.5"/><path d="${line('avalanche')}" fill="none" stroke="#0f766e" stroke-width="2.5"/>${xticks}${startLabel}${calloutSvg}${slices}${tipBox('payoff-tip', 196, 54, ['', '', ''])}</svg>`;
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
