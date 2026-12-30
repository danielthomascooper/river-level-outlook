// The Environment Agency's 15-minute readings between our hourly issues. A gauge can have several level measures
// on different datums, so ours is the one that agrees with our own recent readings.
import type { Trend } from "./when.ts";

export const FM = "https://environment.data.gov.uk/flood-monitoring";
export const TOL_M = 0.02;          // m
export const CHECK_H = 4;
export const MIN_MATCH = 2;
const HOUR = 3600e3, SLOT = 7.5 * 60e3;
const FLAT = 0.02;                  // m
const JUMP = 0.5;                   // m: this far from both neighbours is a bad reading

export interface Feed { ref: string | null; rloi: string | null; offset: number }
export function feedOf(s: { source?: string | null; ea_ref?: string | null; ea_live_url?: string | null; gov_offset_m?: number | null }): Feed | null {
  if (s.source === "nrw") return null;
  const id = /check-for-flooding\.service\.gov\.uk\/station\/([0-9A-Za-z]+)/.exec(s.ea_live_url ?? "")?.[1] ?? null;
  // An RLOIid that is not a number is itself a station reference.
  const ref = s.ea_ref || (id && !/^\d+$/.test(id) ? id : null);
  const rloi = !ref && id ? id : null;
  return ref || rloi ? { ref, rloi, offset: s.gov_offset_m ?? 0 } : null;
}

export interface Reading { t: number; measure: string; v: number }
const tail = (u: string) => u.slice(u.lastIndexOf("/") + 1);

export function parseReadings(j: unknown): Reading[] {
  const items = (j as { items?: unknown })?.items;
  if (!Array.isArray(items)) return [];
  const out: Reading[] = [];
  for (const it of items as { dateTime?: unknown; measure?: unknown; value?: unknown }[]) {
    const t = typeof it.dateTime === "string" ? Date.parse(it.dateTime) : NaN;
    const v = typeof it.value === "number" ? it.value : Array.isArray(it.value) && typeof it.value[0] === "number" ? it.value[0] : NaN;
    const m = typeof it.measure === "string" ? tail(it.measure) : "";
    if (Number.isFinite(t) && Number.isFinite(v) && m) out.push({ t, measure: m, v });
  }
  return out;
}

export function parseStations(j: unknown): string[] {
  const items = (j as { items?: unknown })?.items;
  if (!Array.isArray(items)) return [];
  return (items as { "@id"?: unknown; stationReference?: unknown }[])
    .map((x) => (typeof x["@id"] === "string" ? tail(x["@id"]) : x.stationReference))
    .filter((r): r is string => typeof r === "string" && !!r);
}

function readingAt(rs: Reading[], t: number): number | null {
  let best: Reading | null = null;
  for (const r of rs) if (Math.abs(r.t - t) <= SLOT && (!best || Math.abs(r.t - t) < Math.abs(best.t - t))) best = r;
  return best ? best.v : null;
}

export function checkHours(obs: { t0: string; l: (number | null)[] }, n = CHECK_H): { t: number; m: number }[] {
  const t0 = Date.parse(obs.t0), out: { t: number; m: number }[] = [];
  for (let i = obs.l.length - 1; i >= 0 && out.length < n; i--) {
    const v = obs.l[i];
    if (v !== null && v !== undefined) out.unshift({ t: t0 + i * HOUR, m: v / 1000 });
  }
  return out;
}

export interface Choice { measure: string; n: number; worst: number }
export function chooseMeasure(rs: Reading[], checks: { t: number; m: number }[], offset: number): Choice | null {
  if (!checks.length) return null;
  const by = new Map<string, Reading[]>();
  for (const r of rs) if (/-level-/.test(r.measure)) (by.get(r.measure) ?? by.set(r.measure, []).get(r.measure)!).push(r);
  let best: Choice | null = null;
  for (const [measure, list] of by) {
    let n = 0, worst = 0;
    for (const c of checks) {
      const v = readingAt(list, c.t);
      if (v === null) continue;
      n++; worst = Math.max(worst, Math.abs(v - offset - c.m));
    }
    if (n < Math.min(MIN_MATCH, checks.length) || worst > TOL_M) continue;
    const better = !best || worst < best.worst - 1e-9 || (Math.abs(worst - best.worst) <= 1e-9 && /-stage-/.test(measure) && !/-stage-/.test(best.measure));
    if (better) best = { measure, n, worst };
  }
  return best;
}

export function liveAfter(rs: Reading[], measure: string, offset: number, after: number): { t: number; m: number }[] {
  const pts = rs.filter((r) => r.measure === measure && r.t > after).sort((a, b) => a.t - b.t)
    .filter((r, i, a) => i === 0 || r.t !== a[i - 1].t).map((r) => ({ t: r.t, m: Math.round((r.v - offset) * 1000) / 1000 }));
  return despike(pts);
}

export function hourlySeries(obs: { t0: string; l: (number | null)[] } | null | undefined): { t: number; m: number }[] {
  if (!obs) return [];
  const t0 = Date.parse(obs.t0);
  return obs.l.flatMap((v, i) => (v === null || v === undefined ? [] : [{ t: t0 + i * HOUR, m: v / 1000 }]));
}

export function mergeSeries(ours: { t: number; m: number }[], live: { t: number; m: number }[]): { t: number; m: number }[] {
  const end = ours.length ? ours[ours.length - 1].t : -Infinity;
  return [...ours, ...live.filter((p) => p.t > end)];
}

export function newerReading(ourT: number | null, live: { t: number; m: number }[] | null | undefined): { t: number; m: number } | null {
  const n = live?.length ? live[live.length - 1] : null;
  return n && (ourT === null || n.t > ourT) ? n : null;
}

export function despike(pts: { t: number; m: number }[]): { t: number; m: number }[] {
  return pts.filter((p, i) => {
    const a = pts[i - 1], b = pts[i + 1];
    if (!a || !b) return true;
    const da = p.m - a.m, db = p.m - b.m;
    return !(Math.abs(da) > JUMP && Math.abs(db) > JUMP && Math.sign(da) === Math.sign(db));
  });
}

export function trendOf(pts: { t: number; m: number }[]): Trend | null {
  const last = pts[pts.length - 1];
  if (!last) return null;
  for (const h of [3, 2, 4]) {
    const t = last.t - h * HOUR;
    const p = pts.find((x) => Math.abs(x.t - t) <= SLOT);
    if (p) { const d = last.m - p.m; return d >= FLAT - 1e-9 ? "rising" : d <= -FLAT + 1e-9 ? "falling" : "steady"; }
  }
  return null;
}
