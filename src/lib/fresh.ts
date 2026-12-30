// Between hourly issues the drawn line is moved to the newest 15-minute reading. The correction fades with lead
// time; the tables come from a back-test. Chances and flags stay as issued.
import type { HourlyGauge } from "./hourly.ts";
import { STALE_H } from "./hourly.ts";
import { localTime } from "./when.ts";

const HOUR = 3600e3;

// Rows: age of the issue in whole hours, 0 to 8. Columns: hours ahead of the reading.
export const FRESH_RULE: { leads: number[]; w: number[][]; c: number[][]; k: number[][] } = {
  leads: [1, 2, 3, 4, 6, 8, 12, 16, 24, 48],
  // share of the miss the line takes
  w: [
    [1.1, 1.1, 1.05, 0.975, 0.85, 0.725, 0.6, 0.45, 0.35, 0.1],
    [1.1, 1.1, 1.05, 0.975, 0.85, 0.725, 0.6, 0.45, 0.35, 0.1],
    [1.1, 1.1, 1.05, 0.975, 0.85, 0.725, 0.6, 0.45, 0.35, 0.1],
    [1.1, 1.1, 1.05, 0.975, 0.85, 0.725, 0.6, 0.45, 0.35, 0.1],
    [1.1, 1.1, 1.05, 0.975, 0.85, 0.725, 0.6, 0.45, 0.35, 0.1],
    [1.1, 1.1, 1.05, 0.975, 0.85, 0.725, 0.6, 0.45, 0.35, 0.1],
    [1.1, 1.1, 1.05, 0.975, 0.85, 0.725, 0.6, 0.45, 0.35, 0.1],
    [1.1, 1.1, 1.05, 0.975, 0.85, 0.725, 0.6, 0.45, 0.35, 0.1],
    [1.1, 1.1, 1.05, 0.975, 0.85, 0.725, 0.6, 0.45, 0.35, 0.1],
  ],
  // share of the issued range kept
  c: [
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    [0.45, 0.65, 0.75, 0.8, 0.9, 0.95, 1, 1.05, 1, 1],
    [0.3, 0.5, 0.65, 0.7, 0.85, 0.9, 0.95, 1, 1, 1],
    [0.25, 0.45, 0.55, 0.65, 0.8, 0.85, 0.95, 1, 1, 1],
    [0.25, 0.4, 0.55, 0.6, 0.75, 0.85, 0.95, 1, 1, 1],
    [0.2, 0.35, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1, 1],
    [0.2, 0.3, 0.45, 0.55, 0.7, 0.8, 0.9, 0.95, 1, 1],
    [0.2, 0.3, 0.45, 0.5, 0.7, 0.8, 0.9, 0.95, 1, 1],
    [0.2, 0.3, 0.4, 0.5, 0.65, 0.75, 0.9, 0.9, 1, 1],
  ],
  // share of the miss added to either side
  k: [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0.65, 0.85, 0.9, 0.9, 0.6, 0.5, 0.25, 0.1, 0.2, 0],
    [0.5, 0.7, 0.7, 0.75, 0.6, 0.55, 0.4, 0.25, 0.2, 0],
    [0.35, 0.5, 0.6, 0.65, 0.55, 0.55, 0.35, 0.25, 0.2, 0],
    [0.25, 0.4, 0.45, 0.6, 0.55, 0.4, 0.3, 0.25, 0.2, 0],
    [0.25, 0.4, 0.45, 0.5, 0.5, 0.45, 0.35, 0.2, 0.2, 0],
    [0.2, 0.4, 0.45, 0.45, 0.45, 0.4, 0.3, 0.25, 0.15, 0],
    [0.15, 0.35, 0.35, 0.45, 0.35, 0.35, 0.3, 0.2, 0.15, 0],
    [0.15, 0.3, 0.35, 0.35, 0.4, 0.35, 0.25, 0.25, 0.15, 0],
  ],
};
const K50 = 0.41;

export const FLOOR_MM = 10;
export const READING_H = 3;
export const JUMP_M = 0.5;              // a jump this large may be a bad reading
const MISSES = 3;

export const FRESH_ON = typeof location === "undefined" || new URLSearchParams(location.search).get("fresh") !== "0";

export function ruleAt(age: number, lead: number): { w: number; c: number; k: number } {
  const { leads, w, c, k } = FRESH_RULE, a = Math.trunc(Math.min(Math.max(age, 0), w.length - 1)), n = leads.length;
  let j = 0;
  while (j < n - 2 && lead > leads[j + 1]) j++;
  const f = Math.min(1, Math.max(0, (lead - leads[j]) / (leads[j + 1] - leads[j])));
  const at = (t: number[][]) => t[a][j] + f * (t[a][j + 1] - t[a][j]);
  return { w: at(w), c: at(c), k: at(k) };
}

export interface Hourly5 { m: number; lo50: number; hi50: number; lo90: number; hi90: number }
export function correct(q: Hourly5, e: number, r: { w: number; c: number; k: number }): Hourly5 {
  const m = q.m + r.w * e, x = r.k * Math.abs(e);
  const to = (v: number, s: number) => m + r.c * (v - q.m) + s * x;
  return { m, lo50: to(q.lo50, -K50), hi50: to(q.hi50, K50), lo90: to(q.lo90, -1), hi90: to(q.hi90, 1) };
}
export function floored(q: Hourly5): Hourly5 {
  const lo90 = Math.min(q.lo90, q.m - FLOOR_MM), hi90 = Math.max(q.hi90, q.m + FLOOR_MM);
  return { m: q.m, lo90, hi90, lo50: Math.max(lo90, Math.min(q.lo50, q.m)), hi50: Math.min(hi90, Math.max(q.hi50, q.m)) };
}

// Tidal gauges: a miss there is mostly the tide's timing, so nothing is moved.
export const TIDAL: ReadonlySet<number> = new Set([39001, 70002, 10039511108, 10106120510, 10543621711, 10759929966, 10945598127, 11230605394, 11340675666, 11590232745, 11625903292, 11667643082, 11686400927, 11758984655, 11943184133, 12216126090, 12395307885, 12525419304, 12532535938, 12620979165, 12711584169, 13056100777, 13519151603, 13563576719, 13662719305, 13676072088, 13679054899, 13783387070, 13839416073, 13924468192, 13933267447, 13960005281, 14166438188, 20665602244, 21248230834, 22513822533, 22814257215, 24141642726,
  10751782282, 12077753860, 11281688402, 13350767264, 14176422624]);

export function highOutrun(f: Fresh, high: { m: number; from: number; to: number }): boolean {
  const in24 = f.pts.filter((p) => p.t >= high.from && p.t <= high.to);
  return in24.length > 0 && f.m < high.m && in24.every((p) => p.hi90 / 1000 < high.m);
}

export type FreshSkip = "no forecast" | "old issue" | "no newer reading" | "old reading" | "few readings" | "jump";
export interface Fresh {
  t: number; m: number;
  e: number;
  pts: (Hourly5 & { t: number })[];
}
export function adjustToReading(h: HourlyGauge | null, live: { t: number; m: number }[] | null | undefined, now: number): Fresh | FreshSkip {
  const fc = h?.fc;
  if (!h || !fc || h.held || h.now === null) return "no forecast";
  const issue = Date.parse(h.issue), t0 = Date.parse(fc.t0);
  if (t0 !== issue + HOUR) return "no forecast";
  if (now - issue > STALE_H * HOUR) return "old issue";
  const after = (live ?? []).filter((p) => p.t > issue && p.t <= now), last = after[after.length - 1];
  if (!last) return "no newer reading";
  if (now - last.t >= READING_H * HOUR) return "old reading";
  const read = [{ t: issue, m: h.now / 1000 }, ...after];
  if (read.length < MISSES) return "few readings";
  if (Math.abs(last.m - read[read.length - 2].m) > JUMP_M) return "jump";
  const line = [h.now, ...fc.m];
  const miss = (p: { t: number; m: number }) => {
    const x = (p.t - issue) / HOUR, i = Math.min(Math.floor(x), line.length - 2);
    return p.m * 1000 - (line[i] + (x - i) * (line[i + 1] - line[i]));
  };
  const e = read.slice(-MISSES).map(miss).sort((a, b) => a - b)[(MISSES - 1) / 2];
  const age = (last.t - issue) / HOUR, end = FRESH_RULE.leads[FRESH_RULE.leads.length - 1];
  const pts = fc.m.flatMap((m, i) => {
    const t = t0 + i * HOUR, lead = (t - last.t) / HOUR;
    if (lead <= 0) return [];
    const q = { m, lo50: fc.lo50[i], hi50: fc.hi50[i], lo90: fc.lo90[i], hi90: fc.hi90[i] };
    return [{ t, ...floored(lead > end ? q : correct(q, e, ruleAt(age, lead))) }];
  });
  return pts.length ? { t: last.t, m: last.m, e, pts } : "no forecast";
}

export const freshText = (issue: string, f: Fresh) => `Forecast from ${localTime(Date.parse(issue))}, adjusted to the ${localTime(f.t)} reading`;
