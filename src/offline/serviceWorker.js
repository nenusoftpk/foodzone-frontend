export async function registerServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return { ok: false, reason: "Service worker is only registered in production builds." };
  try {
    const reg = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    return { ok: true, reg };
  } catch (e) { return { ok: false, reason: e.message }; }
}
// Ask the SW to pre-cache every app route plus the current page's static assets.
export async function prepareOfflineAssets(routes) {
  const reg = await navigator.serviceWorker?.ready;
  if (!reg?.active) throw new Error("Service worker not active");
  const assets = [...new Set(performance.getEntriesByType("resource").map((r) => r.name).filter((n) => n.includes("/_next/static/")))];
  return new Promise((resolve, reject) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = (e) => (e.data.ok ? resolve(e.data) : reject(new Error(e.data.error || "Caching failed")));
    reg.active.postMessage({ type: "PRECACHE", urls: [...routes, ...assets] }, [ch.port2]);
    setTimeout(() => reject(new Error("Timed out preparing offline assets")), 60000);
  });
}
