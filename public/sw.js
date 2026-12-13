// App mode (installed homepage): keeps the screens working on a weak signal and shows a friendly
// page when there is no internet. Member data (/api) is never stored on the phone.
const VERSION = 'v1';
const PAGES = `dmc-pages-${VERSION}`;
const STATIC = `dmc-static-${VERSION}`;
const OFFLINE = '/offline.html';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(STATIC).then((c) => c.addAll([OFFLINE, '/icons/icon-192.png'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('dmc-') && k !== PAGES && k !== STATIC).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !fonts) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/uploads/') || url.pathname === '/sw.js') return;

  // Pages: always ask the server first so new content shows at once; fall back to the last copy, then the offline page.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && !url.pathname.includes('/admin')) {
            const copy = res.clone();
            caches.open(PAGES).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(async () => (await caches.match(req)) || (await caches.match(OFFLINE))),
    );
    return;
  }

  // Code bundles (file names change with every deploy), icons, photos and fonts: phone copy first.
  if (fonts || url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/photos/')) {
    e.respondWith(
      caches.match(req).then((hit) => {
        // Hashed bundles never change, so a stored copy is final; the rest is refreshed in the background.
        if (hit && url.pathname.startsWith('/assets/')) return hit;
        const net = fetch(req).then((res) => {
          if (res.ok || res.type === 'opaque') {
            const copy = res.clone();
            caches.open(STATIC).then((c) => c.put(req, copy));
          }
          return res;
        });
        if (hit) { net.catch(() => undefined); return hit; }
        return net;
      }),
    );
  }
});
