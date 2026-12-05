// CLAW Games service worker: network first, cache as the fallback.
//
// Online, every request goes to the network, so a new deploy is live on the
// next load and nothing stale is ever served. Offline (or on a dead
// connection), the last copy that loaded is used, so solo and same-phone play
// keep working on a plane. Only same-origin GETs are touched: room signaling
// (WebSockets to public relays) and TURN lookups pass straight through.
const CACHE = 'claw-games-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
    e.waitUntil((async () => {
        for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', e => {
    const req = e.request;
    if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
    e.respondWith((async () => {
        try {
            const res = await fetch(req);
            if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
            return res;
        } catch (err) {
            const hit = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
            if (hit) return hit;
            throw err;
        }
    })());
});
