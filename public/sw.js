// ClinicDesk Pro service worker: caches the whole app so it opens and works with no connection.
const CACHE = 'clinicdesk-pro-v2';
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    let list = ['/', '/icon.svg', '/manifest.webmanifest'];
    try { list = list.concat(await (await fetch('/precache.json', { cache: 'no-store' })).json()); } catch {}
    await Promise.all([...new Set(list)].map((u) => c.add(u).catch(() => {})));
    self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin || new URL(req.url).pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req, { ignoreSearch: true });
    if (req.mode === 'navigate') {
      try { const r = await fetch(req); if (r.ok) c.put('/', r.clone()); return r; } catch { return (await c.match('/')) || Response.error(); }
    }
    if (hit) { fetch(req).then((r) => r.ok && c.put(req, r)).catch(() => {}); return hit; }
    try { const r = await fetch(req); if (r.ok) c.put(req, r.clone()); return r; } catch { return Response.error(); }
  })());
});
