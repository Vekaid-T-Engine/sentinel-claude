// SENTINEL — boot, routing, preferences, service worker registration.
import { h, icon, clear } from './dom.js';
import { t, setLang, getLang, detectLang } from './i18n.js';
import * as store from './store.js';
import { readPrefs, writePrefs } from './prefs.js';
import * as views from './ui/views.js';
import { dataView } from './ui/data.js';
import { toast } from './ui/components.js';

const ROUTES = {
  '': ['dashboard', views.dashboard],
  assets: ['assets', views.assets],
  risks: ['risks', views.risks],
  incidents: ['incidents', views.incidents],
  tasks: ['tasks', views.tasks],
  report: ['report', views.report],
  data: ['data', (root) => dataView(root, { onLang: changeLang, onTheme: changeTheme })],
};

const view = document.getElementById('view');
let lastRoute = null;

// Only "#/…" hashes are routes; plain anchors (e.g. the skip link) never change the screen.
const isRoute = () => location.hash === '' || location.hash === '#' || location.hash.startsWith('#/');

function parseHash() {
  if (!isRoute()) return { path: lastRoute ?? '', params: new URLSearchParams() };
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  return { path: path.replace(/\/$/, ''), params: new URLSearchParams(query) };
}

function render({ focus = false } = {}) {
  const { path, params } = parseHash();
  const route = ROUTES[path];
  const active = document.activeElement;
  const activeKey = active && active.dataset ? active.dataset.key : null;
  const dialogOpen = document.querySelector('dialog[open]');
  const scrollY = window.scrollY;

  clear(view);
  view.className = `view view-${route ? route[0] : 'notfound'}`;
  if (route) route[1](view, params);
  else views.notFound(view);
  if (!readPrefs().privacyAck) view.prepend(privacyNotice());
  view.setAttribute('aria-busy', 'false');

  const name = route ? route[0] : 'notfound';
  for (const a of document.querySelectorAll('[data-nav]')) {
    if (a.dataset.nav === name) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const h1 = document.getElementById('page-title');
  document.title = h1 && name !== 'dashboard' ? `${h1.textContent} · SENTINEL` : 'SENTINEL';

  if (focus) {
    window.scrollTo(0, 0);
    if (h1) h1.focus({ preventScroll: true });
  } else {
    // Data change re-render: keep scroll position and focus on the same logical control.
    window.scrollTo(0, scrollY);
    if (!dialogOpen && activeKey) {
      // If the control disappeared (e.g. "Mark done"), fall back to the same record's Edit button, then the heading.
      const id = activeKey.replace(/^[a-z]+-/, '');
      const again = document.querySelector(`[data-key="${CSS.escape(activeKey)}"]`)
        || document.querySelector(`[data-key="edit-${CSS.escape(id)}"]`) || h1;
      if (again) again.focus({ preventScroll: true });
    }
  }
}

function privacyNotice() {
  return h('aside', { class: 'banner banner-privacy', 'aria-labelledby': 'privacy-title' },
    icon('lock'),
    h('div', {},
      h('h2', { id: 'privacy-title', text: t('privacy.title') }),
      h('p', { text: t('privacy.body') })),
    h('button', {
      type: 'button', class: 'btn btn-small', text: t('privacy.dismiss'), 'data-key': 'privacy-ack',
      on: { click: () => { writePrefs({ privacyAck: true }); render(); document.getElementById('page-title')?.focus(); } },
    }));
}

function applyStaticI18n() {
  document.documentElement.lang = getLang();
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-label]')) el.setAttribute('aria-label', t(el.dataset.i18nLabel));
  const other = getLang() === 'fr' ? 'EN' : 'FR';
  document.getElementById('lang-code').textContent = other;
  const btn = document.getElementById('lang-toggle');
  btn.setAttribute('aria-label', `${other} — ${t('lang.switchLabel')}`);
  btn.setAttribute('lang', getLang() === 'fr' ? 'en' : 'fr');
}

function changeLang(lang) {
  setLang(lang);
  writePrefs({ lang });
  applyStaticI18n();
  render();
  toast(lang === 'fr' ? 'Langue : français' : 'Language: English');
}

function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}

function changeTheme(theme) {
  writePrefs({ theme });
  applyTheme(theme);
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch((e) => console.warn('SW registration failed', e));
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const status = document.getElementById('offline-status');
    if (status) status.textContent = t('data.offlineReady');
    if (hadController) toast(t('update.ready'), { action: { label: t('update.reload'), run: () => location.reload() } });
  });
}

async function boot() {
  const prefs = readPrefs();
  setLang(detectLang(prefs.lang, navigator.languages || [navigator.language]));
  applyTheme(prefs.theme);
  applyStaticI18n();
  // Anti-clickjacking for hosts that cannot send frame-ancestors / X-Frame-Options (GitHub Pages):
  // never render the app inside a frame.
  if (window.top !== window.self) {
    clear(document.body).append(h('p', { class: 'noscript', text: t('err.framed') }));
    return;
  }
  document.getElementById('lang-toggle').addEventListener('click', () => changeLang(getLang() === 'fr' ? 'en' : 'fr'));

  try {
    await store.init();
  } catch (e) {
    console.error(e);
    clear(view).append(h('div', { class: 'banner banner-error', role: 'alert' }, h('p', { text: t('err.startup') })));
    view.setAttribute('aria-busy', 'false');
    return;
  }
  store.subscribe(() => render());
  document.querySelector('.skip').addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('main').focus();
  });
  window.addEventListener('hashchange', () => {
    if (!isRoute()) return;
    const { path } = parseHash();
    const changedScreen = path !== lastRoute;
    lastRoute = path;
    render({ focus: changedScreen });
  });
  lastRoute = parseHash().path;
  render();
  document.documentElement.classList.add('ready');
  // Non-critical: register the service worker once the page has fully loaded.
  if (document.readyState === 'complete') registerServiceWorker();
  else window.addEventListener('load', registerServiceWorker, { once: true });
}

boot();
