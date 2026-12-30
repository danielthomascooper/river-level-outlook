import { bandAt, hourlyAge } from "./answer.ts";
import { controlledM } from "./controlled.mjs";
import { bandName, type Band } from "./gaugestate.ts";
import type { HourlyGauge } from "./hourly.ts";
import { dayEnd, dayLabel, localDateOf, localTime } from "./when.ts";

const HOUR = 3600e3;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const stamp = (t: number) => `${WEEKDAYS[new Date(`${localDateOf(t)}T12:00:00Z`).getUTCDay()]} ${localTime(t)}`;

export interface Seg { from: number; to: number; b: Band }
export interface Strip {
  kind: "hourly" | "daily";
  segs: Seg[];
  high: { t: number; m: number } | null;
  stale: boolean;
}
export type DayBand = [date: string, m: number, b: Band];

export const RISE_M = 0.05;

export function hourlyStrip(h: HourlyGauge | null, from: number, now: number): Strip | null {
  const age = hourlyAge(h, now);
  if (!h?.fc || h.held || !age.use) return null;
  const end = controlledM(h.id), t0 = Date.parse(h.fc.t0), thr = h.thr.map((v) => (v === null ? null : v / 1000));
  const segs: Seg[] = [];
  let top = -1, first = -1;
  h.fc.m.forEach((mm, i) => {
    const t = t0 + i * HOUR, b = bandAt(mm / 1000, thr, end);
    if (t < from || b === null) return;
    if (first < 0) first = i;
    if (top < 0 || mm > h.fc!.m[top]) top = i;
    const last = segs[segs.length - 1];
    if (last && last.b === b && last.to === t) last.to = t + HOUR; else segs.push({ from: t, to: t + HOUR, b });
  });
  if (!segs.length) return null;
  const rise = top > first && top < h.fc.m.length - 1 && h.fc.m[top] - h.fc.m[first] >= RISE_M * 1000;
  return { kind: "hourly", segs, high: rise ? { t: t0 + top * HOUR, m: h.fc.m[top] / 1000 } : null, stale: !age.fresh };
}

export function dailyStrip(days: DayBand[], from: number, now: number): Strip | null {
  const segs = days.filter(([d]) => dayEnd(d) > now).map(([d, , b]) => ({ from: Math.max(from, dayEnd(d) - 24 * HOUR), to: dayEnd(d), b }));
  return segs.length ? { kind: "daily", segs, high: null, stale: false } : null;
}

export function at(t: number, strip: Strip, h: HourlyGauge | null, days: DayBand[], now: number): { when: string; m: number; b: Band } | null {
  const s = strip.segs.find((x) => t >= x.from && t < x.to);
  if (!s) return null;
  if (strip.kind === "daily") {
    const d = days.find(([x]) => t < dayEnd(x) && t >= dayEnd(x) - 24 * HOUR);
    return d ? { when: `${dayLabel(d[0], now)}, highest`, m: d[1], b: d[2] } : null;
  }
  const t0 = Date.parse(h!.fc!.t0), i = Math.floor((t - t0) / HOUR);
  return { when: stamp(t0 + i * HOUR), m: h!.fc!.m[i] / 1000, b: s.b };
}

export function stripText(s: Strip, now: number, controlled = false): string {
  const name = (b: Band) => bandName(b, controlled);
  if (s.kind === "daily") return `Highest: ${s.segs.map((x) => `${dayLabel(new Date(x.to - 24 * HOUR).toISOString(), now)} ${name(x.b)}`).join(", ")}`;
  const start = s.segs[0].from, end = s.segs[s.segs.length - 1].to, out: string[] = [];
  const peak = Math.max(...s.segs.map((x) => x.b)) as Band;
  if (!peak) return `${name(0)} to ${stamp(end)}`;
  let said = "";
  for (const b of new Set<Band>(controlled ? [3] : [peak, 1])) {
    const i = s.segs.findIndex((x) => x.b >= b);
    let j = i;
    while (j + 1 < s.segs.length && s.segs[j + 1].b >= b && s.segs[j + 1].from === s.segs[j].to) j++;
    const a = s.segs[i].from, z = s.segs[j].to;
    const when = a <= start ? (z >= end ? `to ${stamp(end)}` : `until ${stamp(z)}`) : z >= end ? `from ${stamp(a)}` : `from ${stamp(a)} to ${localDateOf(a) === localDateOf(z) ? localTime(z) : stamp(z)}`;
    if (when !== said) out.unshift(`${name(b)} ${when}`);
    said = when;
  }
  return out.join(", ");
}

export function axisDays(from: number, to: number): { from: number; to: number; date: string }[] {
  const out: { from: number; to: number; date: string }[] = [];
  for (let t = from; t < to; t += HOUR) {
    const date = localDateOf(t), last = out[out.length - 1];
    if (last?.date === date) last.to = Math.min(to, t + HOUR); else out.push({ from: t, to: Math.min(to, t + HOUR), date });
  }
  return out;
}
