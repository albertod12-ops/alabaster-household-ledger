// Alabaster bootstrap: the smallest possible first load. This file only
// owns the shell — the header, the router and the store actions. Every
// view is loaded on demand with a literal dynamic import, so the first
// load is just this file, the stylesheet and index.html.
import { onRender, resetDemo, exportJson, importJson } from './store.js';

const ROUTES = {
  '/': () => import('./views/home.js'),
  '/ledger': () => import('./views/ledger.js'),
  '/bills': () => import('./views/bills.js'),
  '/funds': () => import('./views/funds.js'),
  '/stress': () => import('./views/stress.js'),
};

function currentRoute() {
  const path = location.hash.replace(/^#/, '') || '/';
  return ROUTES[path] ? path : '/';
}

async function render() {
  const view = document.getElementById('view');
  const route = currentRoute();
  document.querySelectorAll('.site-nav a').forEach((link) => {
    link.classList.toggle('active', link.getAttribute('href') === '#' + route);
    if (link.getAttribute('href') === '#' + route) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  try {
    const module = await ROUTES[route]();
    view.innerHTML = module.html();
    if (module.bind) module.bind(view);
  } catch {
    view.innerHTML = '<p class="card">That page could not be loaded. <a href="#/">Back to the Command Desk</a>.</p>';
  }
  window.scrollTo(0, 0);
}

function download(filename, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

document.getElementById('export-json').addEventListener('click', () => {
  download('alabaster-budget.json', exportJson(), 'application/json');
});

document.getElementById('import-json').addEventListener('change', (event) => {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      importJson(String(reader.result));
    } catch {
      alert('That file is not an Alabaster budget.');
    }
  };
  reader.readAsText(file);
  event.target.value = '';
});

document.getElementById('reset-demo').addEventListener('click', () => {
  if (confirm('Reset to the Mercer demo data? Your changes will be lost.')) resetDemo();
});

onRender(render);
window.addEventListener('hashchange', render);
render();
