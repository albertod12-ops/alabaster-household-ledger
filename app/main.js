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
document.getElementById('export-json-m').addEventListener('click', () => {
  download('alabaster-budget.json', exportJson(), 'application/json');
  closeUtilMenu();
});

function readImportFile(file) {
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
}

document.getElementById('import-json').addEventListener('change', (event) => {
  readImportFile(event.target.files[0]);
  event.target.value = '';
});
document.getElementById('import-json-m').addEventListener('change', (event) => {
  readImportFile(event.target.files[0]);
  event.target.value = '';
  closeUtilMenu();
});

document.getElementById('reset-demo').addEventListener('click', () => {
  if (confirm('Reset to the Mercer demo data? Your changes will be lost.')) resetDemo();
});
document.getElementById('reset-demo-m').addEventListener('click', () => {
  closeUtilMenu();
  if (confirm('Reset to the Mercer demo data? Your changes will be lost.')) resetDemo();
});

// Compact utility menu: the mobile header's second row is the nav, so the
// three tools live behind one button (desktop keeps its own buttons).
const utilBtn = document.getElementById('util-menu-btn');
const utilMenu = document.getElementById('util-menu');
function closeUtilMenu() {
  utilMenu.hidden = true;
  utilBtn.setAttribute('aria-expanded', 'false');
}
utilBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  const open = utilMenu.hidden;
  utilMenu.hidden = !open;
  utilBtn.setAttribute('aria-expanded', String(open));
});
document.addEventListener('click', (event) => {
  if (!utilMenu.hidden && !utilMenu.contains(event.target)) closeUtilMenu();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeUtilMenu();
});

onRender(render);
window.addEventListener('hashchange', render);
render();
