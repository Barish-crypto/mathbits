export const DAY = 86400000;
export function vietnamTime(value) {
  const date = new Date(new Date(value).getTime() + 7 * 3600000);
  return { date: date.toISOString().slice(0, 10), dayOfWeek: date.getUTCDay(), hour: date.getUTCHours(), minute: date.getUTCMinutes() };
}
export function ageDays(timestamp, now) { return Math.max(0, (new Date(now).getTime() - Date.parse(timestamp)) / DAY); }
export function decay(timestamp, now) { return Math.exp(-ageDays(timestamp, now) / 30); }
export function slot(hour) { return hour >= 6 && hour < 20 ? Math.floor((hour - 6) / 2) : -1; }
export function slotLabel(index) { return index < 0 ? 'Ngoài 06–20h' : `${String(6 + index * 2).padStart(2, '0')}:00–${String(8 + index * 2).padStart(2, '0')}:00`; }
export function validHistory(visits, now, days = Infinity) { return visits.filter(v => Number.isFinite(Date.parse(v.timestamp)) && Date.parse(v.timestamp) <= new Date(now).getTime() && ageDays(v.timestamp, now) < days); }
export function weightedMean(visits, field, now) {
  let sum = 0, total = 0, pivot = null;
  // Centre values before summing: a constant 5 must remain exactly 5 at threshold boundaries.
  for (const v of visits) if (typeof v[field] === 'number' && Number.isFinite(v[field])) {
    if(pivot===null)pivot=v[field];
    const w=decay(v.timestamp,now);sum+=(v[field]-pivot)*w;total+=w;
  }
  return total ? pivot + sum / total : null;
}
export function clock(minutes) { const m = ((Math.round(minutes) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
