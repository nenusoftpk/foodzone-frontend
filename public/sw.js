/* Restaurant POS service worker: precache on request + runtime caching for offline navigation. */
const CACHE = "rpos-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("message", (e) => {
  if (e.data?.type !== "PRECACHE") return;
  const port = e.ports[0];
  e.waitUntil((async () => {
    try {
      const c = await caches.open(CACHE);
      await Promise.all(e.data.urls.map(async (u) => { try { const r = await fetch(u, { credentials: "same-origin" }); if (r.ok) await c.put(u, r); } catch {} }));
      port.postMessage({ ok: true, count: e.data.urls.length });
    } catch (err) { port.postMessage({ ok: false, error: String(err) }); }
  })());
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then((r) => { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(req, cp)); return r; })
      .catch(async () => (await caches.match(req)) || (await caches.match("/dashboard")) || (await caches.match("/login")) || new Response("Offline - open the app once online first.", { status: 503 })));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(req, cp)); } return r; })));
});
