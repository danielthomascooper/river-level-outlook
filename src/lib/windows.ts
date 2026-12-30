// Each forecast hour gives five percentiles (5, 25, 50, 75, 95). Chances are linear between them, with tails twice
// the length of the last gap.
import type { HourlyGauge } from "./hourly.ts";
import { roundP } from "./mapcode.mjs";
import { stamp } from "./strip.ts";

const HOUR = 3600e3;

export interface Bounds { lo: number | null; hi: number | null }

export const PTS = [0.05, 0.25, 0.5, 0.75, 0.95] as const;
export const TAIL = 2;

export function chanceInside(q: number[], lo: number | null, hi: number | null): number | null {
  if (q.length !== PTS.length || !q.every(Number.isFinite)) return null;
  if ((lo !== null && !Number.isFinite(lo)) || (hi !== null && !Number.isFinite(hi)) || (lo !== null && hi !== null && lo > hi)) return null;
  const v = [...q].sort((a, b) => a - b);
  const x = [v[0] - TAIL * (v[1] - v[0]), ...v, v[4] + TAIL * (v[4] - v[3])];
  const p = [0, ...PTS, 1];
  // They differ only where percentiles coincide.
  const under = (e: number) => {
    const i = x.findIndex((a) => a >= e);
    return i < 0 ? 1 : i === 0 ? 0 : p[i - 1] + ((e - x[i - 1]) / (x[i] - x[i - 1])) * (p[i] - p[i - 1]);
  };
  const upTo = (e: number) => {
    const i = x.findIndex((a) => a > e);
    return i < 0 ? 1 : i === 0 ? 0 : p[i - 1] + ((e - x[i - 1]) / (x[i] - x[i - 1])) * (p[i] - p[i - 1]);
  };
  return Math.max(0, Math.min(1, (hi === null ? 1 : upTo(hi)) - (lo === null ? 0 : under(lo))));
}

export interface Hour { t: number; p: number; rain: boolean }

export const givesChances = (h: HourlyGauge | null): h is HourlyGauge => !!h && !h.held && !!h.fc && !!h.p;

export function hoursInside(h: HourlyGauge | null, w: Bounds, from: number): Hour[] | null {
  if (!givesChances(h)) return null;
  const f = h.fc!, t0 = Date.parse(f.t0);
  const mm = (v: number | null) => (v === null ? null : Math.round(v * 1000));
  const out: Hour[] = [];
  for (let i = 0; i < f.m.length; i++) {
    const t = t0 + i * HOUR;
    if (t < from) continue;
    const p = chanceInside([f.lo90[i], f.lo50[i], f.m[i], f.hi50[i], f.hi90[i]], mm(w.lo), mm(w.hi));
    if (p === null) return null;
    out.push({ t, p, rain: i < f.rain_h });
  }
  return out.length ? out : null;
}

export type Step = 0 | 1 | 2 | 3;
export const STEP_NAMES = ["Unlikely", "Possible", "Likely", "Very likely"] as const;
export function stepOf(p: number): Step {
  const r = roundP(p) ?? 0;
  return r >= 0.8 ? 3 : r >= 0.5 ? 2 : r >= 0.3 ? 1 : 0;
}

const pc = (p: number) => (p < 0.05 ? 0 : 5 * Math.round(p * 20));
export const chanceText = (p: number) => (p < 0.05 ? "under 5%" : pc(p) > 95 ? "over 95%" : `about ${pc(p)}%`);
function rangeText(ps: number[]): string {
  const a = Math.min(...ps), b = Math.max(...ps), ta = chanceText(a), tb = chanceText(b);
  if (ta === tb) return ta;
  if (a < 0.05) return pc(b) > 95 ? "under 5% to over 95%" : `up to ${pc(b)}%`;
  return pc(b) > 95 ? `${pc(a)}% to over 95%` : `${pc(a)}–${pc(b)}%`;
}

export function runs(hs: Hour[]): { from: number; to: number; step: Step; ps: number[] }[] {
  const out: { from: number; to: number; step: Step; ps: number[] }[] = [];
  for (const h of hs) {
    const s = stepOf(h.p), last = out[out.length - 1];
    if (last?.step === s) { last.to = h.t; last.ps.push(h.p); } else out.push({ from: h.t, to: h.t, step: s, ps: [h.p] });
  }
  return out;
}
export function spanText(a: number, b: number): string {
  if (a === b) return stamp(a);
  const x = stamp(a), y = stamp(b);
  return x.slice(0, 3) === y.slice(0, 3) ? `${x}–${y.slice(4)}` : `${x}–${y}`;
}
export const runTexts = (hs: Hour[]) => runs(hs).map((r) => `${spanText(r.from, r.to)}: ${STEP_NAMES[r.step].toLowerCase()} (${rangeText(r.ps)})`);
export const hourWords = (h: Hour) => `${stamp(h.t)}: ${STEP_NAMES[stepOf(h.p)].toLowerCase()}, ${chanceText(h.p)}`;

const NOW_H = 3;
export const isInside = (m: number, w: Bounds) => (w.lo === null || m >= w.lo) && (w.hi === null || m <= w.hi);

export function nowText(w: Bounds, level: { m: number; t: number } | null, now: number): string | null {
  if (!level) return null;
  return `${isInside(level.m, w) ? "Inside" : "Outside"} ${now - level.t <= NOW_H * HOUR ? "now" : `at ${stamp(level.t)}`}`;
}

const OFF_M = 0.02;
export function offRange(h: HourlyGauge | null, level: { m: number; t: number } | null): "above" | "below" | null {
  if (!h?.fc || !level) return null;
  const i = Math.round((level.t - Date.parse(h.fc.t0)) / HOUR);
  if (!(i >= 0 && i < h.fc.m.length)) return null;
  return level.m > h.fc.hi90[i] / 1000 + OFF_M ? "above" : level.m < h.fc.lo90[i] / 1000 - OFF_M ? "below" : null;
}

export function aheadText(hs: Hour[], outside = false): string {
  const end = hs[hs.length - 1].t, start = hs[0].t;
  const on: [number, number][] = [];
  for (const h of hs) {
    if (stepOf(h.p) < 2) continue;
    const last = on[on.length - 1];
    if (last && h.t - last[1] === HOUR) last[1] = h.t; else on.push([h.t, h.t]);
  }
  if (on.length) {
    const say = ([a, b]: [number, number]) => (a === start && b > a && !outside ? `${b === end ? "to" : "until"} ${stamp(b)}` : spanText(a, b));
    const more = on.length > 2 ? ` and ${on.length - 2} more` : "";
    return `Most likely inside: ${on.slice(0, 2).map(say).join(", ")}${more}`;
  }
  const top = hs.reduce((a, b) => (b.p > a.p ? b : a));
  return top.p < 0.05 ? `Under 5% at every hour to ${stamp(end)}` : `Highest chance: ${stamp(top.t)}, ${chanceText(top.p)}`;
}

const m2 = (v: number) => v.toFixed(Math.abs(v * 100 - Math.round(v * 100)) > 1e-6 ? 3 : 2);
export function boundsText(w: Bounds): string {
  if (w.lo !== null && w.hi !== null) return `${m2(w.lo)}–${m2(w.hi)} m`;
  return w.hi !== null ? `below ${m2(w.hi)} m` : w.lo !== null ? `above ${m2(w.lo)} m` : "";
}
