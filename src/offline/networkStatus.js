export const isOnline = () => (typeof navigator === "undefined" ? true : navigator.onLine);
export function subscribeNetwork(cb) {
  window.addEventListener("online", cb); window.addEventListener("offline", cb);
  return () => { window.removeEventListener("online", cb); window.removeEventListener("offline", cb); };
}
