// A water day is named by its start date and runs 09:00 to 09:00 GMT, whatever the season.

const HOUR = 3600e3, DAY = 86400e3;
const TZ = "Europe/London";
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const localDateOf = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(t));
export const localTime = (t: number) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t));
const weekday = (date: string) => WEEKDAYS[new Date(`${date.slice(0, 10)}T12:00:00Z`).getUTCDay()];
const nextDate = (date: string) => new Date(Date.parse(`${date.slice(0, 10)}T12:00:00Z`) + DAY).toISOString().slice(0, 10);

export const waterDayOf = (now: number) => new Date(now - 9 * HOUR).toISOString().slice(0, 10);

export const dayEnd = (date: string) => Date.parse(`${nextDate(date)}T09:00:00Z`);

export const dayEnded = (date: string, now: number | null) => now !== null && now >= dayEnd(date);

export function liveFrom(days: string[], now: number | null): number {
  let i = 0;
  while (i < days.length && dayEnded(days[i], now)) i++;
  return i;
}

export function dayLabel(date: string, now: number | null): string {
  const d = date.slice(0, 10);
  if (now === null) return weekday(d);
  const today = localDateOf(now);
  if (d === waterDayOf(now) && d !== today) return `To ${localTime(dayEnd(d))}`;
  return d === today ? "Today" : weekday(d);
}

export const peakLabel = (observedTo: string) => {
  const t = Date.parse(observedTo);
  return `Peak to ${localTime(t)} ${weekday(localDateOf(t))}`;
};

export const observedToOf = (issue: string) => `${nextDate(issue)}T09:00:00Z`;

export function hourText(t: number, now: number): string {
  const d = localDateOf(t), today = localDateOf(now), time = localTime(t);
  if (d === today) return time;
  return d === nextDate(today) ? `${time} tomorrow` : `${time} ${weekday(d)}`;
}

export const openWindows = <W extends string>(ws: readonly W[], issue: string, now: number): W[] =>
  ws.filter((w) => Date.parse(issue) + Number(w) * HOUR > now);

export type Trend = "rising" | "falling" | "steady";

export function latestReading(t0: string, l: (number | null)[]): { t: number; mm: number; trend: Trend | null } | null {
  let i = l.length - 1;
  while (i >= 0 && (l[i] === null || l[i] === undefined)) i--;
  if (i < 0) return null;
  const mm = l[i] as number, start = Date.parse(t0);
  const j = [i - 3, i - 2, i - 4].find((k) => k >= 0 && l[k] !== null && l[k] !== undefined);
  const d = j === undefined ? null : mm - (l[j] as number);
  return { t: start + i * HOUR, mm, trend: d === null ? null : d >= 20 ? "rising" : d <= -20 ? "falling" : "steady" };
}
