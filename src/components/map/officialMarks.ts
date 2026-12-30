"use client";
import type { LayerSpecification, Map as MlMap } from "maplibre-gl";
import { BADGE_H, badgePaths, badgeWidth, type Severity } from "@/lib/official";
import type { MapGauge } from "@/lib/mapview";

export type OfficialMarks = Map<number, Severity>;
const SRC = "official", LAYER = "g-official", HALO = 1.5, PX = 17;
const IMG = (s: Severity) => `rlo-o${s}`;

function images(map: MlMap, ink: string, card: string) {
  const pr = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1))), k = PX / BADGE_H;
  for (const s of [1, 2, 3] as Severity[]) {
    const W = Math.ceil(badgeWidth(s) * k + 2 * HALO), H = Math.ceil(PX + 2 * HALO), cv = document.createElement("canvas");
    cv.width = W * pr; cv.height = H * pr;
    const x = cv.getContext("2d")!, p = badgePaths(s), body = new Path2D(p.body);
    x.scale(pr, pr); x.translate(W - HALO - badgeWidth(s) * k, H - HALO - PX); x.scale(k, k);
    x.lineJoin = "round";
    x.strokeStyle = card; x.lineWidth = 2 * HALO + 1.5; x.stroke(body);
    x.fillStyle = s === 3 ? card : ink; x.fill(body);
    x.strokeStyle = ink; x.lineWidth = 1.5; x.stroke(body);
    x.fillStyle = s === 3 ? ink : card; x.fill(new Path2D(p.marks));
    const img = x.getImageData(0, 0, cv.width, cv.height);
    if (map.hasImage(IMG(s))) map.updateImage(IMG(s), img); else map.addImage(IMG(s), img, { pixelRatio: pr });
  }
}

const SIZE = [0.62, 0.75, 0.9, 1.1];
export interface MarkShape { kind: (id: number) => number; kinds: number[]; zooms: number[]; radius: (kind: number, step: number) => number }
const drawn = new WeakMap<MlMap, { marks: OfficialMarks; ink: string; key: unknown }>();
export function drawOfficial(map: MlMap, gauges: MapGauge[], marks: OfficialMarks | null, shape: MarkShape, key: unknown, ink: string, card: string) {
  if (!marks?.size) { if (map.getLayer(LAYER)) map.removeLayer(LAYER); if (map.getSource(SRC)) map.removeSource(SRC); return; }
  const was = drawn.get(map), src = map.getSource(SRC) as { setData?: (d: unknown) => void } | undefined;
  if (!map.hasImage(IMG(1)) || was?.ink !== ink) images(map, ink, card);
  if (!src || was?.marks !== marks || was.key !== key) {
    const data: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: gauges.filter((g) => marks.has(g.id)).map((g) => (
      { type: "Feature", geometry: { type: "Point", coordinates: [g.lon, g.lat] }, properties: { id: g.id, s: marks.get(g.id), r: shape.kind(g.id) } })) };
    if (src) src.setData?.(data); else map.addSource(SRC, { type: "geojson", data });
  }
  drawn.set(map, { marks, ink, key });
  if (!map.getLayer(LAYER)) {
    const step = (f: (i: number) => unknown) => ["interpolate", ["linear"], ["zoom"], ...shape.zooms.flatMap((z, i) => [z, f(i)])];
    // The tail's tip on the mark's edge, in the image's own px before scaling.
    const off = (r: number, i: number) => { const d = +(HALO - (shape.radius(r, i) * 0.7) / SIZE[i]).toFixed(2); return ["literal", [d, d]]; };
    map.addLayer({ id: LAYER, type: "symbol", source: SRC,
      layout: { "icon-image": ["concat", "rlo-o", ["to-string", ["get", "s"]]], "icon-anchor": "bottom-right", "icon-offset": step((i) => ["match", ["get", "r"], ...shape.kinds.flatMap((r) => [r, off(r, i)]), off(0, i)]),
                "icon-size": step((i) => SIZE[i]),
                "icon-allow-overlap": true, "icon-ignore-placement": true, "symbol-sort-key": ["-", 0, ["get", "s"]] } } as unknown as LayerSpecification);
  }
}
