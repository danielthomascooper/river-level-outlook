"use client";
import type { LayerSpecification, Map as MlMap } from "maplibre-gl";
import type { Official } from "@/components/official";
import type { Message } from "@/lib/official";
import { areaFeatures, detailFiles, roughFiles, shapesOf, type AreaFC, type Box, type Shape, type ShapeFile } from "@/lib/officialareas";
import { areaPopup } from "./AreaPopup";

const SRC = "official-areas", TAP_PX = 6;
const FILLS = ["oa-fill", "oa-hatch"], LAYERS = [...FILLS, "oa-line3", "oa-line", "oa-spot"];

const files = new Map<string, Promise<Map<string, Shape>>>();
function load(name: string): Promise<Map<string, Shape>> {
  let p = files.get(name);
  if (!p) {
    p = fetch(`/official/shapes/${name}.json`, { priority: "low" }).then(async (r) => {
      if (!r.ok) throw new Error(name);
      return shapesOf((await r.json()) as ShapeFile);
    }).catch(() => { files.delete(name); return new Map<string, Shape>(); });
    files.set(name, p);
  }
  return p;
}

function image(map: MlMap, id: string, size: number, draw: (x: CanvasRenderingContext2D) => void) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size * 2;
  const x = cv.getContext("2d")!;
  x.scale(2, 2); draw(x);
  const img = x.getImageData(0, 0, cv.width, cv.height);
  if (map.hasImage(id)) map.updateImage(id, img); else map.addImage(id, img, { pixelRatio: 2 });
}
function images(map: MlMap, ink: string, card: string) {
  const T = 8, hatch = (cross: boolean) => (x: CanvasRenderingContext2D) => {
    x.strokeStyle = ink; x.lineWidth = 1.1; x.beginPath();
    for (const d of [-T, 0, T]) { x.moveTo(d - 1, T + 1); x.lineTo(d + T + 1, -1); if (cross) { x.moveTo(d - 1, -1); x.lineTo(d + T + 1, T + 1); } }
    x.stroke();
  };
  image(map, "rlo-h2", T, hatch(false)); image(map, "rlo-h1", T, hatch(true));
  for (const [id, a] of [["rlo-w2", 5], ["rlo-w1", 7]] as const) {
    image(map, id, 10, (x) => { const o = (10 - a) / 2; x.fillStyle = card; x.fillRect(o - 1, o - 1, a + 2, a + 2); x.fillStyle = ink; x.fillRect(o, o, a, a); });
  }
}

const bySev = (severe: unknown, warning: unknown, alert: unknown) => ["match", ["get", "s"], 1, severe, 2, warning, alert];
const zoomed = (...v: [number, unknown][]) => ["interpolate", ["linear"], ["zoom"], ...v.flat()];
function specs(ink: string): LayerSpecification[] {
  const shape = ["!", ["has", "p"]], warned = ["<", ["get", "s"], 3], join = { "line-join": "round" };
  return [
    { id: "oa-fill", type: "fill", source: SRC, filter: shape, paint: { "fill-color": ink, "fill-antialias": false, "fill-opacity": bySev(0.14, 0.1, 0.12) } },
    { id: "oa-hatch", type: "fill", source: SRC, filter: ["all", shape, warned], paint: { "fill-pattern": bySev("rlo-h1", "rlo-h2", "rlo-h2"), "fill-opacity": zoomed([6, 0.3], [9, 0.4]) } },
    { id: "oa-line3", type: "line", source: SRC, filter: ["all", shape, ["!", warned]], layout: join,
      minzoom: 8.5, paint: { "line-color": ink, "line-width": zoomed([9, 0.6], [12, 1.1]), "line-opacity": zoomed([8.5, 0], [10, 0.4]) } },
    { id: "oa-line", type: "line", source: SRC, filter: ["all", shape, warned], layout: join,
      paint: { "line-color": ink, "line-width": zoomed([5, bySev(1.4, 0.8, 0)], [9, bySev(2.2, 1.3, 0)], [12, bySev(3, 1.8, 0)]), "line-opacity": 0.8 } },
    { id: "oa-spot", type: "symbol", source: SRC, maxzoom: 9, filter: ["has", "p"],
      layout: { "icon-image": bySev("rlo-w1", "rlo-w2", "rlo-w2"), "icon-size": zoomed([5, 0.7], [8, 1]), "icon-allow-overlap": true, "icon-ignore-placement": true, "symbol-sort-key": ["-", 0, ["get", "s"]] } },
  ] as unknown as LayerSpecification[];
}

export interface OfficialAreas {
  set: (f: Official | null) => void;
  want: (view: Box, zoom: number) => void;
  draw: (map: MlMap, ink: string, card: string, before: string) => boolean;
  at: (map: MlMap, pt: { x: number; y: number }) => Message[];
  popup: (msgs: Message[]) => { el: HTMLElement; close: () => void };
}
export function officialAreas(changed: () => void): OfficialAreas {
  let feed: Official | null = null, marked = new Set<string>(), rough = new Map<string, Shape>(), detail = new Map<string, Shape>(), data: AreaFC | null = null;
  let drawn: AreaFC | null = null, drawnOn: unknown = null, inkOf = "", asked = 0;
  const renew = () => { data = feed ? areaFeatures(feed.msgs, rough, detail, marked) : null; };
  const all = async (names: string[]) => new Map((await Promise.all(names.map(load))).flatMap((m) => [...m]));
  return {
    set: (f) => { if (f !== feed) { feed = f; asked++; marked = new Set([...(f?.by.values() ?? [])].flatMap((ms) => ms.map((m) => m.code))); renew(); } },
    want: async (view, zoom) => {
      const f = feed, n = ++asked;
      if (!f) return;
      const r = await all(roughFiles(f.msgs));
      if (n !== asked) return;
      if (r.size !== rough.size) { rough = r; renew(); changed(); }
      const names = detailFiles(f.msgs, rough, view, zoom);
      if (!names.length) return;
      const d = await all(names);
      if (n !== asked) return;
      const had = detail.size;
      detail = new Map([...detail, ...d]);
      if (detail.size !== had) { renew(); changed(); }
    },
    draw: (map, ink, card, before) => {
      if (!data?.features.length) {
        for (const l of LAYERS) if (map.getLayer(l)) map.removeLayer(l);
        if (map.getSource(SRC)) map.removeSource(SRC);
        drawn = null;
        return false;
      }
      if (!map.hasImage("rlo-h2") || inkOf !== ink) { images(map, ink, card); inkOf = ink; }
      const src = map.getSource(SRC) as { setData?: (d: unknown) => void } | undefined;
      if (!src) map.addSource(SRC, { type: "geojson", data }); else if (drawn !== data || drawnOn !== src) src.setData?.(data);
      drawn = data; drawnOn = map.getSource(SRC);
      for (const s of specs(ink)) if (!map.getLayer(s.id)) map.addLayer(s, before);
      return true;
    },
    popup: (msgs) => areaPopup(msgs, feed!.at),
    at: (map, pt) => {
      if (!feed || !map.getLayer(LAYERS[0])) return [];
      let hits = map.queryRenderedFeatures([pt.x, pt.y], { layers: FILLS });
      if (!hits.length) hits = map.queryRenderedFeatures([[pt.x - TAP_PX, pt.y - TAP_PX], [pt.x + TAP_PX, pt.y + TAP_PX]], { layers: LAYERS.filter((l) => map.getLayer(l)) });
      const codes = new Set(hits.map((h) => String(h.properties.code)));
      return feed.msgs.filter((m) => codes.has(m.code)).sort((a, b) => a.sev - b.sev || (b.since ?? "").localeCompare(a.since ?? ""));
    },
  };
}
