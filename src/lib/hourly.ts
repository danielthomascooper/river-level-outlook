// Hourly forecast files. Levels are integer millimetres.

import { controlledM } from "./controlled.mjs";

export type Chances = (number | null)[];

export interface HourlySummary {
  schema: string;
  issue: string;
  made: string;
  hours: number;
  usable: number[];
  // id, band forecast, hour, window (h), band now, held, chance of the band forecast, fall as [band, hour]
  g: [number, number, number | null, number | null, number | null, number, (number | null)?, ([number, number] | null)?][];
  sets?: Record<string, number>;
  files?: Map<number, HourlyGauge>;
}
export const CHANCE_SETS = ["main", "newer"];

export interface HourlyGauge {
  schema: string;
  id: number;
  issue: string;
  made: string;
  held: number;
  why: string | null;
  thr: (number | null)[];
  now: number | null;
  obs: { t0: string; l: (number | null)[] };
  fc?: { t0: string; rain_h: number; m: number[]; lo50: number[]; hi50: number[]; lo90: number[]; hi90: number[] };
  p?: Record<"6" | "12" | "24", Chances>;
  wmax?: Record<"6" | "12" | "24", [number, number, number]>;
  first?: { b: number; h: number | null; w: 6 | 12 | 24 | null };
}

export const STALE_H = 9;
export const GONE_H = 30;
export const WINDOWS = ["6", "12", "24"] as const;

export const needsFile = (s: HourlySummary): number[] =>
  s.g.filter((r) => controlledM(r[0]) !== null && !r[5] && ((r[4] ?? 0) >= 2 || r[1] >= 2)).map((r) => r[0]);

const arr = (a: unknown, n?: number) => Array.isArray(a) && (n === undefined || a.length === n);

// mm: a line that only skims a threshold is not a fall
export const FALL_MM = 10;
export function pathFall(g: HourlyGauge | null, c: number | null): { b: number; at: number } | null {
  if (!g?.fc || g.held || !c || g.thr.some((t) => t === null)) return null;
  const thr = g.thr as number[], m = g.fc.m, t0 = Date.parse(g.fc.t0);
  const end = Math.round((Date.parse(g.issue) - t0) / 3600e3) + 24;
  if (!(end >= 0 && end < m.length)) return null;
  const b = thr.filter((t) => m[end] > t - FALL_MM).length;
  if (b >= c || Math.max(g.now ?? -Infinity, ...m.slice(0, end)) <= thr[c - 1] - FALL_MM) return null;
  let i = end;
  while (i > 0 && m[i - 1] < thr[b]) i--;
  return { b, at: t0 + i * 3600e3 };
}

export function checkGauge(x: unknown): HourlyGauge | null {
  const g = x as HourlyGauge | null;
  if (!g || typeof g !== "object" || !String(g.schema).startsWith("1.") || !Number.isFinite(Date.parse(g.issue))) return null;
  if (!g.obs || !arr(g.obs.l) || !Number.isFinite(Date.parse(g.obs.t0)) || !arr(g.thr, 3)) return null;
  if (g.held) return { ...g, fc: undefined, p: undefined };
  const f = g.fc, n = f?.m.length;
  if (!f || !n || !Number.isFinite(Date.parse(f.t0)) || ![f.lo50, f.hi50, f.lo90, f.hi90].every((a) => arr(a, n))) return null;
  return g;
}
