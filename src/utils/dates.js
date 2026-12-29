// Pakistan has no DST, so Asia/Karachi is a fixed UTC+5 offset. All ranges are computed in that zone.
const OFF = 5 * 3600000;
const DAY = 86400000;
const shifted = (d) => new Date(new Date(d).getTime() + OFF);
export const dayStart = (d = new Date()) => { const s = shifted(d); return new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate()) - OFF); };
export const dayEnd = (d = new Date()) => new Date(dayStart(d).getTime() + DAY - 1);
export const addDays = (d, n) => new Date(new Date(d).getTime() + n * DAY);
export const weekStart = (d = new Date()) => addDays(dayStart(d), -((shifted(d).getUTCDay() + 6) % 7));
export const monthStart = (d = new Date()) => { const s = shifted(d); return new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), 1) - OFF); };
export const monthEnd = (d = new Date()) => { const s = shifted(d); return new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + 1, 1) - OFF - 1); };
export const yearStart = (d = new Date()) => new Date(Date.UTC(shifted(d).getUTCFullYear(), 0, 1) - OFF);
export const yearEnd = (d = new Date()) => new Date(Date.UTC(shifted(d).getUTCFullYear() + 1, 0, 1) - OFF - 1);
export const sameDay = (a, b) => dayStart(a).getTime() === dayStart(b).getTime();

export function presetRange(preset, now = new Date()) {
  const iso = (a, b) => ({ from: a.toISOString(), to: b.toISOString() });
  switch (preset) {
    case "today": return iso(dayStart(now), dayEnd(now));
    case "yesterday": { const y = addDays(now, -1); return iso(dayStart(y), dayEnd(y)); }
    case "this_week": return iso(weekStart(now), dayEnd(addDays(weekStart(now), 6)));
    case "last_week": { const s = addDays(weekStart(now), -7); return iso(s, dayEnd(addDays(s, 6))); }
    case "this_month": return iso(monthStart(now), monthEnd(now));
    case "last_month": { const p = addDays(monthStart(now), -1); return iso(monthStart(p), monthEnd(p)); }
    case "this_year": return iso(yearStart(now), yearEnd(now));
    case "last_year": { const p = addDays(yearStart(now), -1); return iso(yearStart(p), yearEnd(p)); }
    default: return { from: null, to: null };
  }
}
// "yyyy-MM-dd" inputs -> inclusive ISO range (the whole end day is included)
export function inputRange(from, to) {
  const p = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d) - OFF; };
  return { from: from ? new Date(p(from)).toISOString() : null, to: to ? new Date(p(to) + DAY - 1).toISOString() : null };
}
export const toDateInput = (d = new Date()) => shifted(d).toISOString().slice(0, 10);
export const toTimeInput = (d = new Date()) => shifted(d).toISOString().slice(11, 16);
export const monthKey = (d = new Date()) => shifted(d).toISOString().slice(0, 7);
const f = (opts) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", ...opts });
const fDate = f({ day: "2-digit", month: "short", year: "numeric" });
const fTime = f({ hour: "2-digit", minute: "2-digit", hour12: true });
export const fmtDate = (d) => (d ? fDate.format(new Date(d)) : "—");
export const fmtTime = (d) => (d ? fTime.format(new Date(d)).toUpperCase() : "—");
export const fmtDateTime = (d) => (d ? `${fmtDate(d)}, ${fmtTime(d)}` : "—");
export const hourOf = (d) => shifted(d).getUTCHours();
export const dayKey = (d) => shifted(d).toISOString().slice(0, 10);
export const minutesSince = (d) => Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
export const combine = (date, time = "00:00") => { const [y, m, d] = date.split("-").map(Number); const [hh, mm] = time.split(":").map(Number); return Date.UTC(y, m - 1, d, hh, mm) - OFF; };
