// Colour, sort order and words are all decided on the rounded value the reader sees.

export { roundP } from "./mapcode.mjs";
import { roundP } from "./mapcode.mjs";

export function fmtP(p: number | null | undefined): string {
  if (p === null || p === undefined || Number.isNaN(p)) return "–";
  if (p < 0.05) return "<5%";
  const r = Math.round(p * 20) / 20;
  if (r > 0.95) return ">95%";
  return `${Math.round(r * 100)}%`;
}

export function fmtChange(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "";
  if (Math.abs(v) < 0.02) return "steady";
  const dir = v > 0 ? "up" : "down";
  const a = Math.abs(v);
  return a > 1 ? `${dir} ${a.toFixed(1)} m` : `${dir} ${Math.round(a * 100)} cm`;
}

export type Band = "b0" | "b1" | "b2" | "b3" | "low" | "na";

export function band(p: number | null | undefined, usable = true): Band {
  const r = roundP(p);
  if (r === null) return "na";
  if (!usable) return "low";
  return r >= 0.5 ? "b3" : r >= 0.3 ? "b2" : r >= 0.1 ? "b1" : "b0";
}

export function fmtM(v: number | null | undefined, digits = 2): string {
  return v === null || v === undefined || Number.isNaN(v) ? "–" : `${v.toFixed(digits)} m`;
}

export function fmtRange(lo: number | null | undefined, hi: number | null | undefined): string {
  if (lo === null || lo === undefined || hi === null || hi === undefined) return "–";
  const d = hi - lo < 0.1 ? 2 : 1;
  return `${lo.toFixed(d)}–${hi.toFixed(d)} m`;
}

const TZ = "Europe/London";
const part = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, ...o }).format(d);

// Fixed, because ICU versions differ ("Sep" or "Sept").
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function fmtDay(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "–";
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function fmtTime(iso: string): string {
  return part(new Date(iso), { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

export function zone(iso: string): string {
  const z = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, timeZoneName: "short" }).formatToParts(new Date(iso))
    .find((p) => p.type === "timeZoneName")?.value ?? "";
  return z === "GMT+1" ? "BST" : z === "UTC" ? "GMT" : z;
}

export function fmtDateTime(iso: string): string {
  return `${fmtTime(iso)} ${zone(iso)}, ${fmtDay(localDate(iso))}`;
}

export function localDate(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(iso));
}

export function dayWindow(iso: string): string {
  const s = `${iso}T09:00:00Z`;
  const e = new Date(Date.parse(s) + 86400e3).toISOString();
  const wd = (x: string) => part(new Date(x), { weekday: "short" });
  return `${fmtTime(s)} ${wd(s)} to ${fmtTime(e)} ${wd(e)} (${zone(s)})`;
}

export function inTen(v: number | null | undefined): string {
  return v === null || v === undefined || Number.isNaN(v) ? "–" : `${Math.round(v * 10)} in 10`;
}

export function stationName(s: { river: string | null; name: string | null; id: number }): string {
  return s.river && s.name ? `${s.river} · ${s.name}` : s.name ?? s.river ?? `Station ${s.id}`;
}

export function stationTitle(s: { river: string | null; name: string | null; id: number }): string {
  return s.river && s.name ? `${s.river} at ${s.name}` : s.name ?? s.river ?? `Station ${s.id}`;
}

export const NOW_TEXT: Record<string, string> = {
  normal: "Normal", raised: "Raised", high: "High", very_high: "Very high",
};

export function heldLine(s: { held_public?: string | null; held_since?: string | null; held_reason?: string | null }): { head: string; why: string; group: string } {
  const r = s.held_reason ?? "";
  const since = s.held_since ?? /(\d{4}-\d{2}-\d{2})/.exec(r)?.[1] ?? null;
  let why = s.held_public ?? "Readings from this gauge are missing or look faulty.", group = "Readings missing or faulty";
  if (/flow record unavailable/.test(r)) { why = "Some of the readings the forecast needs have been missing from this gauge for several weeks."; group = "Readings missing for several weeks"; }
  else if (/no flow reading/.test(r)) { why = "Some of the readings the forecast needs are missing from this gauge for the latest day."; group = "Readings missing for the latest day"; }
  else if (/no complete level day/.test(r)) group = "Incomplete level readings for the latest day";
  else if (/no level reading/.test(r)) group = "No level reading for the latest day";
  else if (since) group = "Sensor faults";
  if (since) why = why.replace(new RegExp(` since ${fmtDate(since).replace(/ /g, "\\s")}`), "");
  const weeks = /flow record unavailable/.test(r);
  return { head: since ? `No daily forecast since ${fmtDate(since)}` : weeks ? "No daily forecast for several weeks" : NO_DAILY_TODAY, why, group };
}
export const NO_DAILY_TODAY = "No daily forecast today";
export const heldText = (h: { head: string; why: string }) => `${h.head}: ${h.why.charAt(0).toLowerCase()}${h.why.slice(1)}`;

export const OFFICIAL_ROWS: { k: "w" | "a" | "n"; label: string; short: string }[] = [
  { k: "w", label: "EA: property flooding possible", short: "EA flood" },
  { k: "a", label: "EA: flood alerts possible", short: "EA alert" },
  { k: "n", label: "EA: top of normal range", short: "EA normal" },
];
