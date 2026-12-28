// App mode (installed homepage): keeps the screens working on a weak signal and shows a friendly
// page when there is no internet. Member data (/api) is never stored on the phone.
const VERSION = 'v2';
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

// Push notifications: new sign-ups and applications for staff, new notices and programs for members.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  const zh = (d.url || '').startsWith('/zh');
  e.waitUntil(self.registration.showNotification(d.title || (zh ? '多文化幸福中心' : '다문화행복센터'), {
    body: d.body || '',
    icon: '/icons/icon-192.png', // center logo, shown large beside the text
    badge: '/icons/badge-96.png', // small white logo in the Android status bar
    tag: d.tag || undefined,
    renotify: !!d.tag,
    requireInteraction: !!d.sticky, // staff alerts stay on screen until tapped or swiped (on computers)
    vibrate: [200, 100, 200],
    timestamp: Date.now(),
    actions: [{ action: 'open', title: zh ? '查看' : '바로 보기' }],
    data: { url: d.url || '/' },
  }));
});

// The phone replaced this device's push address: subscribe again and tell the server, keeping the device's settings.
self.addEventListener('pushsubscriptionchange', (e) => {
  e.waitUntil((async () => {
    const old = e.oldSubscription;
    const key = (old && old.options && old.options.applicationServerKey)
      || (await fetch('/api/rpc/pushKey', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'dmc' }, body: '{}' }).then((r) => r.json()).then((j) => { const k = (j.result || j).key; const raw = atob((k + '='.repeat((4 - (k.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, (c) => c.charCodeAt(0)); }));
    const sub = e.newSubscription || (await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
    const j = sub.toJSON();
    await fetch('/api/rpc/pushRenew', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'dmc' }, body: JSON.stringify({ oldEndpoint: old && old.endpoint, endpoint: j.endpoint, keys: j.keys }) });
  })().catch(() => undefined));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin === self.location.origin && 'focus' in w) { await w.focus(); if ('navigate' in w) return w.navigate(url); return; }
    }
    return self.clients.openWindow(url);
  })());
});
