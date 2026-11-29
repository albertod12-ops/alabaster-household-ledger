// Money, date and percent formatting. One job: make every number on the
// site read the same way, with tabular figures so columns line up.

export function money(amount) {
  const sign = amount < 0 ? '−' : '';
  const abs = Math.abs(amount);
  return sign + '$' + abs.toLocaleString('en-US', {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function money2(amount) {
  return (amount < 0 ? '−$' : '$') + Math.abs(amount).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function compact(amount) {
  if (Math.abs(amount) >= 1000) return '$' + (amount / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return money(amount);
}

export function pct(part, whole) {
  if (!whole) return '0%';
  return Math.round((part / whole) * 100) + '%';
}

export function shortDate(iso) {
  const [, month, day] = iso.split('-').map(Number);
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return names[month - 1] + ' ' + day;
}

export function monthName(iso) {
  const [, month] = iso.split('-').map(Number);
  return ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'][month - 1];
}

export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
