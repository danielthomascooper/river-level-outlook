import type { ExpressionSpecification, LayerSpecification, LineLayerSpecification, StyleSpecification } from "maplibre-gl";

type Expr = ExpressionSpecification;
const ROAD_FADE_ZOOM = 8, ROAD_FADE = 0.55;
export const FINE_ZOOM = 8;
// Far out, round corners are most of a line's triangles and smaller than a pixel.
export const LINE_JOIN = ["step", ["zoom"], "miter", FINE_ZOOM, "round"] as unknown as Expr;

export const LINE_CAP = ["step", ["zoom"], "square", FINE_ZOOM, "round"] as unknown as Expr;

const LATIN = ["coalesce", ["get", "name:latin"], ["get", "name_en"], ["get", "name"]] as unknown as Expr;

function plainEnds(l: LineLayerSpecification, always: boolean): LineLayerSpecification {
  const layout = { ...l.layout };
  if (layout["line-join"] === "round") layout["line-join"] = always ? "miter" : LINE_JOIN;
  if (layout["line-cap"] === "round") layout["line-cap"] = always ? "square" : LINE_CAP as unknown as "round";
  return { ...l, layout };
}

function slimLayer(l: LayerSpecification): LayerSpecification {
  if (l.type === "symbol") {
    const f = l.layout?.["text-field"] as unknown;
    if (!Array.isArray(f) || f[0] !== "case" || JSON.stringify(f[1]) !== '["has","name:nonlatin"]') return l;
    return { ...l, layout: { ...l.layout, "text-field": ["case", f[1], LATIN, f[3]] as unknown as Expr } };
  }
  if (l.type === "fill" && l.id === "landuse_residential") return { ...l, paint: { ...l.paint, "fill-antialias": false } };
  if (l.type === "fill" && l.id === "park") return { ...l, paint: { ...l.paint, "fill-antialias": ["step", ["zoom"], false, FINE_ZOOM, true] as unknown as Expr } };
  if (l.type === "line" && l["source-layer"] === "transportation") {
    const o = l.paint?.["line-opacity"] ?? 1;
    const paint = typeof o !== "number" ? l.paint : { ...l.paint,
      "line-opacity": ["interpolate", ["linear"], ["zoom"], ROAD_FADE_ZOOM - 1, o, ROAD_FADE_ZOOM, o * ROAD_FADE] as unknown as Expr };
    return plainEnds({ ...l, paint } as LineLayerSpecification, l.id === "highway_major_subtle");
  }
  if (l.type === "line" && l["source-layer"] === "boundary" && !l.paint?.["line-dasharray"]) return plainEnds(l, false);
  return l;
}

export const pageColour = (s: StyleSpecification): string | null => {
  const c = s.layers.find((l) => l.type === "background")?.paint?.["background-color"];
  return typeof c === "string" ? c : null;
};

// Without this the library redraws the whole map for every frame of every added layer's fade.
export const slimStyle = (s: StyleSpecification): StyleSpecification => ({ ...s, transition: { duration: 0, delay: 0 }, layers: s.layers.filter((l) => l.type !== "background" || !pageColour(s)).map(slimLayer) });

const OWN: Record<number, [number, number, number, number]> = { 3: [3, 2, 4, 2], 4: [6, 4, 8, 5], 5: [13, 9, 17, 11], 6: [30, 19, 32, 21], 7: [61, 39, 64, 43] };
export function ownTile(url: string, origin: string): string {
  const m = /^https:\/\/tiles\.openfreemap\.org\/planet\/.*\/(\d+)\/(\d+)\/(\d+)\.pbf$/.exec(url);
  if (!m) return url;
  const [z, x, y] = m.slice(1).map(Number), b = OWN[z];
  return b && x >= b[0] && y >= b[1] && x <= b[2] && y <= b[3] ? `${origin}/basemap/${z}/${x}/${y}.pbf` : url;
}
