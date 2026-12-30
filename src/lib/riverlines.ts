import { GeoJSONVT } from "@maplibre/geojson-vt";
import { fromGeojsonVt } from "@maplibre/vt-pbf";
import type { Band } from "./gaugestate.ts";
import { LINE_LAYER, LINE_MAXZOOM, type LineFile, type OneFile } from "./riverrows.ts";

// u, d: gauges upstream and downstream. n: band, -1 not drawn. e: 1 when n is the fitted level.
export interface PieceProps { u: number; d: number; n: number; e: number }
export interface OneProps { g: number; s: "u" | "d"; n: number }
export type LineFC = GeoJSON.FeatureCollection<GeoJSON.LineString, PieceProps | OneProps>;
export type Bands = Map<number, Band>;
export type Quiet = ReadonlySet<number>;

// Integers, degrees x 1e5: the first point whole, each next one a step from the last.
export function decodeLine(c: number[]): [number, number][] {
  const out: [number, number][] = [];
  let x = 0, y = 0;
  for (let j = 0; j + 1 < c.length; j += 2) { x += c[j]; y += c[j + 1]; out.push([x / 1e5, y / 1e5]); }
  return out;
}

export function lineSet(between: LineFile | null, one: OneFile | null, fitted: number[] | null): (bands: Bands, quiet?: Quiet) => LineFC {
  const w: number[] = [], fit: number[] = [], features: LineFC["features"] = [];
  between?.features.forEach(({ properties: p, c }, i) => {
    const m = fitted ? fitted[i] : -1;
    w.push(p.w); fit.push(m >= 0 && m <= 3 ? m : -1);
    features.push({ type: "Feature", properties: { u: p.u, d: p.d, n: -1, e: 0 }, geometry: { type: "LineString", coordinates: decodeLine(c) } });
  });
  one?.features.forEach(({ properties: p, c }) => {
    features.push({ type: "Feature", properties: { g: p.g, s: p.s, n: -1 }, geometry: { type: "LineString", coordinates: decodeLine(c) } });
  });
  return (bands, quiet = new Set()) => {
    features.forEach(({ properties: p }, i) => {
      if ("g" in p) { p.n = bands.get(p.g) ?? (quiet.has(p.g) ? 0 : -1); return; }
      const u = bands.get(p.u), d = bands.get(p.d), calm = quiet.has(p.u) || quiet.has(p.d);
      p.n = u !== undefined && d !== undefined ? Math.round(w[i] * u + (1 - w[i]) * d) : u ?? d ?? (calm ? 0 : fit[i]);
      p.e = u === undefined && d === undefined && !calm && fit[i] >= 0 ? 1 : 0;
    });
    return { type: "FeatureCollection", features };
  };
}

const EXTENT = 8192, PX = EXTENT / 512;
export function tiler(lines: LineFC): (z: number, x: number, y: number) => ArrayBuffer {
  const index = new GeoJSONVT(lines, { maxZoom: LINE_MAXZOOM, extent: EXTENT, buffer: 128 * PX, tolerance: 0.375 * PX });
  return (z, x, y) => {
    const t = index.getTile(z, x, y);
    return t ? fromGeojsonVt({ [LINE_LAYER]: t }, { version: 2, extent: EXTENT }).slice().buffer as ArrayBuffer : new ArrayBuffer(0);
  };
}

const json = async <T,>(u: string): Promise<T | null> => { try { const r = await fetch(u); return r.ok ? ((await r.json()) as T) : null; } catch { return null; } };
export async function loadLineSet(origin: string, issue: string): Promise<((bands: Bands, quiet?: Quiet) => LineFC) | null> {
  const [r, one, state] = await Promise.all([json<LineFile>(`${origin}/geo/rivers.json`), json<OneFile>(`${origin}/geo/rivers_one.json`),
    json<{ issue?: string; n: number[] }>(`${origin}/data/v1/river_state.json`)]);
  if (!r) return null;
  return lineSet(r, one, state && Array.isArray(state.n) && state.n.length === r.features.length && (!state.issue || state.issue === issue) ? state.n : null);
}
