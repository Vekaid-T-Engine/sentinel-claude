// SENTINEL service worker — versioned app-shell cache, offline-first, same-origin GET only.
// Bump VERSION on every release: old caches are deleted on activation.
const VERSION = '1.0.4';
const CACHE = `sentinel-shell-${VERSION}`;
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css?v=1.0.4',
  './js/app.js?v=1.0.4',
  './js/dom.js',
  './js/i18n.js',
  './js/model.js',
  './js/backup.js',
  './js/integrity.js',
  './js/db.js',
  './js/store.js',
  './js/sample.js',
  './js/prefs.js',
  './js/ui/components.js',
  './js/ui/forms.js',
  './js/ui/views.js',
  './js/ui/data.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' bypasses the HTTP cache so a new version never mixes old and new files.
  const fresh = SHELL.map((u) => new Request(u, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(fresh)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('sentinel-shell-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // never proxy third parties

  if (req.mode === 'navigate') {
    // App shell for navigations; network is only a fallback when the shell is missing.
    event.respondWith(caches.match('./index.html').then((hit) => hit || fetch(req)));
    return;
  }
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    })),
  );
});
