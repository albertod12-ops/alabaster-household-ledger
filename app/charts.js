// Inline SVG charts. No library, no canvas, no network: each function
// returns an SVG string the views drop into the page.

export function trendChart(months) {
  // months: [{month:'2026-09', spent:3986.9}, ...] plus income per month.
  const width = 520;
  const height = 118;
  const pad = 8;
  const max = Math.max(...months.map((m) => Math.max(m.income, m.spent)), 1);
  const groupWidth = (width - pad * 2) / months.length;
  const barWidth = Math.min(34, (groupWidth - 28) / 2);
  let bars = '';
  months.forEach((m, i) => {
    const x = pad + i * groupWidth + (groupWidth - barWidth * 2 - 8) / 2;
    const incomeH = (m.income / max) * (height - 34);
    const spentH = (m.spent / max) * (height - 34);
    bars += `<rect x="${x.toFixed(1)}" y="${(height - 22 - incomeH).toFixed(1)}" width="${barWidth}" height="${incomeH.toFixed(1)}" rx="3" fill="#0f766e"/><rect x="${(x + barWidth + 8).toFixed(1)}" y="${(height - 22 - spentH).toFixed(1)}" width="${barWidth}" height="${spentH.toFixed(1)}" rx="3" fill="#d8cfc0"/><text x="${(x + barWidth).toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="11" fill="#6b655c">${m.month.slice(5)} · $${Math.round(m.spent).toLocaleString()}</text>`;
  });
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Income and spending by month" style="width:100%;height:auto;display:block">${bars}</svg>`;
}

export function payoffChart(points) {
  // points: [{month:0, snowball:8250, avalanche:8250}, ...] balances over time.
  const width = 520;
  const height = 150;
  const maxBalance = Math.max(...points.map((p) => Math.max(p.snowball, p.avalanche)), 1);
  const maxMonth = Math.max(...points.map((p) => p.month), 1);
  const x = (month) => 34 + (month / maxMonth) * (width - 44);
  const y = (balance) => 8 + (1 - balance / maxBalance) * (height - 30);
  const line = (key) => points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.month).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ');
  // The "$ owed" label sits top-right, clear of the lines that start top-left.
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Debt balance over time" style="width:100%;height:auto;display:block"><line x1="34" y1="${height - 22}" x2="${width - 10}" y2="${height - 22}" stroke="#e3ddd2" stroke-width="1"/><path d="${line('snowball')}" fill="none" stroke="#b45309" stroke-width="2.5"/><path d="${line('avalanche')}" fill="none" stroke="#0f766e" stroke-width="2.5"/><text x="34" y="${height - 8}" font-size="11" fill="#6b655c">Month 0</text><text x="${width - 10}" y="${height - 8}" text-anchor="end" font-size="11" fill="#6b655c">Debt-free</text><text x="${width - 10}" y="18" text-anchor="end" font-size="11" fill="#6b655c">$${Math.round(maxBalance).toLocaleString()} owed</text></svg>`;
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
