/* Mes révisions : fonctionne hors connexion.
   L'appli est gardée en cache ; content.json est d'abord demandé au réseau (nouveaux quiz), sinon pris dans le cache. */
const VERSION = 'v10-2026-12-28';
const CACHE = 'mes-revisions-' + VERSION;
const SHELL = [
  './', 'index.html', 'app.css', 'app.js', 'content.json', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-48.png',
  'fonts/carlito-latin-400-normal.woff2', 'fonts/carlito-latin-700-normal.woff2', 'fonts/carlito-latin-400-italic.woff2',
  'fonts/carlito-latin-ext-400-normal.woff2', 'fonts/carlito-latin-ext-700-normal.woff2',
  'fichiers/maths-exercices-guides.html', 'fichiers/maths-vecteurs.html'
];

self.addEventListener('install', e => {
  // cache: 'reload' : on prend les fichiers neufs sur le serveur, pas ceux du cache du navigateur
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('mes-revisions-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.endsWith('/content.json')) {
    e.respondWith(
      fetch(req, { cache: 'no-store' })
        .then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('content.json', copy)); } return res; })
        .catch(() => caches.match('content.json'))
    );
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  })));
});
