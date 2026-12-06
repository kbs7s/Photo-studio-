// Photo Studio service worker: makes the app work fully offline after the first visit.
// build.py rewrites VERSION from a hash of the shipped files, so every release gets a fresh cache.
const VERSION = '08e03d42cfe0';
const CACHE = 'photo-studio-' + VERSION;
const CORE = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('photo-studio-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // the app makes no external requests
  if (req.mode === 'navigate') {
    // App shell: answer from cache instantly (works offline), refresh in the background.
    e.respondWith(caches.open(CACHE).then(async c => {
      const hit = await c.match('./index.html');
      const net = fetch(req).then(r => { if (r.ok && url.pathname.match(/\/(index\.html)?$/)) c.put('./index.html', r.clone()); return r; });
      if (hit) { e.waitUntil(net.catch(() => { })); return hit; }
      return net.catch(() => c.match('./'));
    }));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => {
    if (r.ok && r.type === 'basic') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return r;
  })));
});
