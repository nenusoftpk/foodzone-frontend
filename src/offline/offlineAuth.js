export async function hashPassword(pw) {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("rpos:" + pw));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch { return "plain:" + pw; }
}
const KEY = "rpos_session";
export const saveSession = (userId, remember) => { clearSession(); (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify({ userId, kind: "local" })); };
export const readSession = () => { try { return JSON.parse(localStorage.getItem(KEY) || sessionStorage.getItem(KEY) || "null"); } catch { return null; } };
export const clearSession = () => { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); };
