import type { Message } from "./official";

// Rings of integers, degrees x 1e4, longitude first: the first point whole, each next one a step from the last.
// Not closed.
export type Packed = number[][][];
// boxes: an area's true box, where the rough shape has lost an outlying piece.
export interface ShapeFile { v: 1; areas: Record<string, Packed>; boxes?: Record<string, Box> }
export type Box = [number, number, number, number];
export interface Shape { rings: [number, number][][][]; box: Box; mid: [number, number] }

export const DETAIL_ZOOM = 8.5;

const RIVER = /^(\d{3})(WAF|FWF)/;
export function filesOf(code: string): { rough: string; detail: string } | null {
  const m = RIVER.exec(code);
  return m && { rough: `${m[1]}o`, detail: `${m[1]}${m[2] === "WAF" ? "a" : "w"}` };
}
export const roughFiles = (msgs: Message[]): string[] => [...new Set(msgs.flatMap((m) => filesOf(m.code)?.rough ?? []))].sort();
export function detailFiles(msgs: Message[], rough: Map<string, Shape>, view: Box, zoom: number): string[] {
  if (zoom < DETAIL_ZOOM) return [];
  return [...new Set(msgs.flatMap((m) => {
    const b = rough.get(m.code)?.box;
    return b && b[0] <= view[2] && b[2] >= view[0] && b[1] <= view[3] && b[3] >= view[1] ? [filesOf(m.code)!.detail] : [];
  }))].sort();
}

export const shapesOf = (f: ShapeFile): Map<string, Shape> => new Map(Object.entries(f.areas).map(([code, p]) => {
  const s = unpack(p), b = f.boxes && Object.hasOwn(f.boxes, code) ? f.boxes[code] : null;
  return [code, b ? { ...s, box: b.map((v) => v / 1e4) as Box } : s];
}));
export function unpack(p: Packed): Shape {
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  let mid: [number, number] = [0, 0], most = -1;
  const rings = p.map((poly) => poly.map((r, k) => {
    const out: [number, number][] = [];
    let x = 0, y = 0, w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
    for (let i = 0; i + 1 < r.length; i += 2) {
      x += r[i]; y += r[i + 1];
      out.push([x / 1e4, y / 1e4]);
      w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y);
    }
    out.push(out[0]);
    if (k === 0) {
      box[0] = Math.min(box[0], w / 1e4); box[1] = Math.min(box[1], s / 1e4); box[2] = Math.max(box[2], e / 1e4); box[3] = Math.max(box[3], n / 1e4);
      if ((e - w) * (n - s) > most) { most = (e - w) * (n - s); mid = [(w + e) / 2e4, (s + n) / 2e4]; }
    }
    return out;
  }));
  return { rings, box, mid };
}

export type AreaFC = GeoJSON.FeatureCollection<GeoJSON.MultiPolygon | GeoJSON.Point, { code: string; s: number; p?: 1 }>;
// A warning too small to see from far out, with no gauge badge, also gets a point.
export function areaFeatures(msgs: Message[], rough: Map<string, Shape>, detail: Map<string, Shape>, marked: Set<string>): AreaFC {
  const features: AreaFC["features"] = [];
  for (const m of msgs) {
    const at = rough.get(m.code), sh = detail.get(m.code) ?? at;
    if (!sh) continue;
    const properties = { code: m.code, s: m.sev };
    features.push({ type: "Feature", properties, geometry: { type: "MultiPolygon", coordinates: sh.rings } });
    if (m.sev < 3 && !marked.has(m.code)) features.push({ type: "Feature", properties: { ...properties, p: 1 }, geometry: { type: "Point", coordinates: (at ?? sh).mid } });
  }
  return { type: "FeatureCollection", features };
}
