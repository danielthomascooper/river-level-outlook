import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { bandAt } from "./answer";
import { controlledM, thrOf } from "./controlled.mjs";
import { getLatest, getMap, getRivers, getStation } from "./data";
import { stationTitle } from "./format";
import { gaugeCodes } from "./mapcode.mjs";
import type { RiverMapData, RiverRowsData, RowGauge } from "./riverrows";
import { bare, joining, orderedOf, riverEntries, travelTimes, type Net, type Piece, type RiverEntry } from "./riverpages";
import { placeOf } from "./seo";
import type { DayBand } from "./strip";
import type { Station } from "./types";

const geo = <T,>(f: string, none: T): T => {
  const p = path.join(process.cwd(), "public", "geo", f);
  return existsSync(p) ? (JSON.parse(readFileSync(p, "utf8")) as T) : none;
};

let entries: RiverEntry[] | undefined, net: Net | undefined, travel: Map<string, number> | undefined;
export const getRiverEntries = (): RiverEntry[] => (entries ??= riverEntries(getRivers()?.rivers ?? []));
export const getNet = (): Net =>
  (net ??= { ...geo<{ gauges: Net }>("gauge_net.json", { gauges: {} }).gauges, ...geo<{ gauges: Net }>("gauge_net_more.json", { gauges: {} }).gauges });
export const getTravel = (): Map<string, number> =>
  (travel ??= travelTimes(getLines().features));

type Line = Piece & { properties: { w: number }; c: number[] };
type One = { properties: { g: number; s: "u" | "d" }; c: number[] };
let lines: { features: Line[] } | undefined, ones: { features: One[] } | undefined, fitted: number[] | null | undefined;
const getLines = () => (lines ??= geo<{ features: Line[] }>("rivers.json", { features: [] }));
const getOnes = () => (ones ??= geo<{ features: One[] }>("rivers_one.json", { features: [] }));
const getFitted = (): number[] | null => {
  if (fitted !== undefined) return fitted;
  const p = path.join(process.cwd(), "public", "data", "v1", "river_state.json");
  const s = existsSync(p) ? (JSON.parse(readFileSync(p, "utf8")) as { issue?: string; n: number[] }) : null;
  return (fitted = s && Array.isArray(s.n) && s.n.length === getLines().features.length && (!s.issue || s.issue === getMap()?.issue) ? s.n : null);
};

export const placeName = (s: Station) => placeOf(s) ?? stationTitle(s);

export function riverRows(r: RiverEntry): RiverRowsData {
  const gauges = r.g.map((id) => getStation(String(id))!).filter(Boolean);
  const latest = getLatest(), travel = getTravel(), joins = joining(r, getRiverEntries(), getNet());
  const known = orderedOf(r);
  const nameOf = (id: number) => getRiverEntries().find((e) => e.g.includes(id))!.name;
  const rows = gauges.map((d, i): RowGauge => {
    const s = d.station, thr = thrOf(s.id, s.thresholds_m), top = controlledM(s.id);
    const held = s.status === "held", m = held ? null : s.level_now_m ?? null;
    const lag = i + 1 < known ? travel.get(`${s.id}>${gauges[i + 1].station.id}`) : undefined;
    const j = i < known ? joins.get(s.id) : undefined;
    return {
      id: s.id, n: placeName(s), c: gaugeCodes(s, d.forecast, latest.lead_days), m, b: bandAt(m, thr, top),
      d: held ? [] : (d.forecast?.leads ?? []).flatMap((l): DayBand[] => {
        const q = l.quantiles_m.q50, b = bandAt(q, thr, top);
        return q === null || b === null ? [] : [[l.date, Math.round(q * 1000) / 1000, b]];
      }),
      ...(lag ? { h: lag } : {}),
      ...(j ? { j: j.map((id) => { const y = getStation(String(id))!; return { id, n: `${bare(nameOf(id))} at ${placeName(y.station)}`, c: gaugeCodes(y.station, y.forecast, latest.lead_days) }; }) } : {}),
    };
  });
  return { rows: rows.slice(0, known), loose: rows.slice(known), days: latest.lead_days.map((l) => l.date), observedTo: latest.observed_to, generatedAt: latest.generated_at };
}

export function riverMap(r: RiverEntry): RiverMapData | null {
  const map = getMap(), on = new Set(r.g), gauges = map?.gauges.filter((g) => on.has(g.id)) ?? [];
  if (!map || !gauges.length) return null;
  const rivers: RiverMapData["rivers"] = { features: [] }, state: number[] = [];
  getLines().features.forEach((f, i) => {
    if (!on.has(f.properties.u)) return;
    rivers.features.push({ properties: { u: f.properties.u, d: f.properties.d, w: f.properties.w }, c: f.c });
    state.push(getFitted()?.[i] ?? -1);
  });
  const one = { features: getOnes().features.filter((f) => on.has(f.properties.g)).map((f) => ({ properties: { g: f.properties.g, s: f.properties.s }, c: f.c })) };
  const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  const add = (x: number, y: number) => { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); };
  for (const g of gauges) add(g.lon, g.lat);
  for (const { c } of [...rivers.features, ...one.features]) { let x = 0, y = 0; for (let j = 0; j + 1 < c.length; j += 2) add((x += c[j]) / 1e5, (y += c[j + 1]) / 1e5); }
  return { map: { ...map, gauges }, rivers, state, one, bbox: box };
}
