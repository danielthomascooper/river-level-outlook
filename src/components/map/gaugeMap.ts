"use client";
import type { ExpressionSpecification, FilterSpecification, LayerSpecification, StyleSpecification, Map as MlMap, MapMouseEvent, Marker as MlMarker, Popup as MlPopup } from "maplibre-gl";
import type { Official } from "@/components/official";
import { loadHourlySummary } from "@/components/hourlyData";
import { ARROW_SCALE, gaugeStates, keyBands, sameMarks, type Band, type GaugeState, type KeyItem } from "@/lib/gaugestate";
import type { HourlySummary } from "@/lib/hourly";
import type { Message } from "@/lib/official";
import { isDark, onTheme } from "@/lib/theme";
import { hasWebGL } from "@/lib/webgl";
import { HOME_BOUNDS, TOWN_ZOOM, type MapData, type MapGauge, type View } from "@/lib/mapview";
import { LINE_LAYER, LINE_MAXZOOM, type RiverMapData } from "@/lib/riverrows";
import type { ThresholdKey } from "@/lib/types";
import { gaugeFeatures, markKind, loadMapData } from "./mapData";
import type { OfficialAreas } from "./officialAreas";
import { LINE_CAP, LINE_JOIN, ownTile, pageColour, slimStyle } from "./basemap";
import { drawOfficial, type MarkShape, type OfficialMarks } from "./officialMarks";
import { reachPopup } from "./reach";
import { riverLines } from "./riverLines";

// Runs when the module is evaluated, before hydration, so the map's files are already on their way.
if (typeof window !== "undefined" && window.location.pathname === "/") { loadMapData().catch(() => {}); void loadHourlySummary(); if (hasWebGL()) void import("maplibre-gl").catch(() => {}); }

const TAP_PX = 12;                  // half the side of the box a tap searches
const GAUGE_LAYERS = ["g-dot", "g-ring", "g-core", "g-arrow"];
const SUMMARY_GRACE_MS = 250;

// Mark radii (px) at each of ZOOMS, by kind: Normal, Raised, High, Very high, no reading. High and Very high are a
// disc (CORE) inside a ring (RING wide).
const ZOOMS = [5, 7, 9, 12];
const RADII = [[2, 2.8, 4.2, 5.4], [2.9, 4, 6, 7.6], [4.4, 5.7, 8.2, 10.2], [5.6, 7.2, 10.2, 12.6], [1.2, 1.5, 2, 2.6]];
const CORE: Record<number, number[]> = { 2: [2.2, 3, 4.5, 5.7], 3: [3, 4, 6, 7.6] }, RING: Record<number, number[]> = { 2: [1.2, 1.4, 1.9, 2.3], 3: [1.5, 1.8, 2.4, 2.9] };
const NO_DOT = 5;                    // kind of a Normal gauge that is rising: drawn as the arrow alone
const ARROW = [9.4, 11, 13.5, 16], ARROW_MAX = 16, ARROW_W = 0.95, HALO = 1.6, HOLLOW = 2.6;
// River widths (px) by band, from the national view inwards.
const W_NAT = [0.5, 1.5, 2.3, 3.2], W_REG = [1.1, 2.6, 3.9, 5.4], W_NEAR = [1.8, 3.6, 5.2, 7];
const ONE_DASH = [2.6, 1.5], ONE_WIDTH = 0.85, ONE_OPACITY = 0.75;
// A blocked host can hang rather than fail.
const STYLE_WAIT_MS = 10000;
// Drawing at a phone's full ratio of 3 costs more than twice as much for little visible gain.
const MAX_RATIO = 2;
const FADE_MS = 300;

export interface GaugeMapOptions {
  labels: Record<ThresholdKey, string>;
  cooperative: boolean;
  onFail: () => void;
  onSelect: (id: number | null) => void;
  onRiver?: (gauge: number) => void;
  onViewGauge?: (gauge: number) => void;
  onHover?: (id: number | null) => void;
  only?: RiverMapData;
  hash?: boolean;
  onView?: (v: View) => void;
  onAreas?: (on: boolean) => void;
  padding?: () => { top: number; bottom: number; left: number; right: number };
}
export interface GaugeMap {
  setStates: (s: Map<number, GaugeState>) => void;
  setKeys: (k: KeyItem[]) => void;
  setOfficial: (m: OfficialMarks | null) => void;
  setAreas: (f: Official | null) => void;
  setSelected: (id: number | null) => void;
  setHover: (id: number | null) => void;
  setRiver: (ids: number[] | null) => void;
  setPin: (at: [number, number] | null) => void;
  flyTo: (at: [number, number], minZoom: number) => void;
  clearOf: (at: [number, number], left: number, margin: number) => void;
  fitBox: (bbox: [number, number, number, number]) => void;
  remove: () => void;
}

type Expr = ExpressionSpecification;
type Spec = { id: string; type: "circle" | "line" | "symbol"; source: string; "source-layer"?: string; minzoom?: number; maxzoom?: number; filter?: FilterSpecification;
  layout?: Record<string, unknown>; paint?: Record<string, unknown> };
interface Colours { lv: [string, string, string, string]; grey: string; card: string; fg: string; mut: string }

function addIcons(map: MlMap, c: Colours) {
  const pr = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1)));
  const icons: [string, boolean, Band][] = [...([1, 2, 3] as Band[]).map((b): [string, boolean, Band] => [`rlo-u${b}`, false, b]),
                                            ...([0, 1, 2] as Band[]).map((b): [string, boolean, Band] => [`rlo-d${b}`, true, b])];
  for (const [id, down, b] of icons) {
    const col = c.lv[b], max = ARROW_MAX * ARROW_SCALE[b];
    const h = max * 0.84, w = max * ARROW_W, W = Math.ceil(w + 2 * HALO), H = Math.ceil(max + 2 * HALO);
    const cv = document.createElement("canvas");
    cv.width = W * pr; cv.height = H * pr;
    const x = cv.getContext("2d")!;
    x.scale(pr, pr);
    const cx = W / 2, y0 = (H - h) / 2, y1 = y0 + h;
    x.translate(0, H / 2); x.scale(1, down ? -1 : 1); x.translate(0, -H / 2);
    x.beginPath();
    x.moveTo(cx, y0); x.lineTo(cx + w / 2, y1); x.lineTo(cx - w / 2, y1); x.closePath();
    x.lineJoin = "round"; x.lineWidth = 2 * HALO; x.strokeStyle = c.card; x.stroke();
    if (id === "rlo-d0") {
      x.save(); x.clip();
      x.lineWidth = 2 * HOLLOW; x.strokeStyle = col; x.fillStyle = c.card; x.fill(); x.stroke();
      x.restore();
    } else { x.fillStyle = col; x.fill(); }
    const img = x.getImageData(0, 0, cv.width, cv.height);
    if (map.hasImage(id)) map.updateImage(id, img); else map.addImage(id, img, { pixelRatio: pr });
  }
}

const zoomed = (f: (i: number) => Expr | number): Expr => ["interpolate", ["linear"], ["zoom"], ...ZOOMS.flatMap((z, i) => [z, f(i)])] as Expr;
const markShape = (states: Map<number, GaugeState>): MarkShape => ({
  kind: (id) => markKind(states.get(id)), kinds: [1, 2, 3, 4, NO_DOT], zooms: ZOOMS, radius: (r, i) => (r === NO_DOT ? ARROW[i] * 0.3 : RADII[r][i]) });
const byKind = (v: (r: number) => unknown): Expr => ["match", ["get", "r"], 1, v(1), 2, v(2), 3, v(3), 4, v(4), v(0)] as Expr;
const picked: Expr = ["==", ["get", "m"], 1];
const gapOf = (r: 2 | 3, i: number) => +(RADII[r][i] - RING[r][i] - CORE[r][i]).toFixed(2);

function gaugeSpecs(c: Colours, selected: number): Spec[] {
  const arrowSize = zoomed((i) => ARROW[i] / ARROW_MAX);
  const ringed: FilterSpecification = ["in", ["get", "r"], ["literal", [2, 3]]], ringSort = { "circle-sort-key": ["+", ["*", ["get", "m"], 10], ["get", "r"]] };
  const of23 = (v: Record<number, number[]>) => zoomed((i) => ["match", ["get", "r"], 3, v[3][i], v[2][i]] as Expr);
  const ringColour: Expr = ["case", picked, ["match", ["get", "r"], 3, c.lv[3], c.lv[2]], c.grey];
  return [
    { id: "g-dot", type: "circle", source: "gauges", filter: ["all", ["!=", ["get", "r"], NO_DOT], ["!", ringed]] as FilterSpecification,
      layout: ringSort,
      paint: { "circle-radius": zoomed((i) => byKind((r) => RADII[r][i])),
               "circle-color": ["case", picked, byKind((r) => (r === 4 ? c.grey : c.lv[r])), c.grey],
               "circle-opacity": ["case", picked, byKind((r) => (r === 4 ? 0.6 : 1)), 0.3],
               "circle-stroke-color": c.card, "circle-stroke-opacity": ["case", picked, 1, 0.3],
               "circle-stroke-width": zoomed((i) => byKind((r) => (r === 4 ? 0 : i === 0 ? 0.6 : 1.1))) } },
    { id: "g-ring", type: "circle", source: "gauges", filter: ringed, layout: ringSort,
      paint: { "circle-radius": of23({ 2: RADII[2], 3: RADII[3] }), "circle-color": ringColour, "circle-opacity": ["case", picked, 1, 0],
               "circle-stroke-color": c.card, "circle-stroke-opacity": ["case", picked, 1, 0], "circle-stroke-width": zoomed((i) => (i === 0 ? 0.6 : 1.1)) } },
    { id: "g-core", type: "circle", source: "gauges", filter: ringed, layout: ringSort,
      paint: { "circle-radius": of23(CORE), "circle-color": ringColour, "circle-opacity": ["case", picked, 1, 0.3],
               "circle-stroke-color": c.card, "circle-stroke-opacity": ["case", picked, 1, 0.3],
               "circle-stroke-width": zoomed((i) => ["match", ["get", "r"], 3, gapOf(3, i), gapOf(2, i)] as Expr) } },
    { id: "g-arrow", type: "symbol", source: "gauges", filter: [">", ["get", "a"], 0],
      layout: { "icon-image": ["case", [">=", ["get", "a"], 10], ["concat", "rlo-d", ["to-string", ["-", ["get", "a"], 10]]], ["concat", "rlo-u", ["to-string", ["get", "a"]]]],
                "icon-anchor": ["match", ["get", "r"], NO_DOT, "center", "left"], "icon-size": arrowSize,
                "icon-offset": zoomed((i) => ["match", ["get", "r"], NO_DOT, ["literal", [0, 0]],
                  byKind((r) => ["literal", [(RADII[r][i] - 1) / (ARROW[i] / ARROW_MAX), 0]])]),
                "icon-allow-overlap": true, "icon-ignore-placement": true,
                "symbol-sort-key": ["+", ["*", ["get", "m"], 10], ["case", [">=", ["get", "a"], 10], 0, ["get", "a"]]] },
      paint: { "icon-opacity": ["case", picked, 1, 0.2] } },
    { id: "g-sel", type: "circle", source: "gauges", filter: ["==", ["get", "id"], selected],
      paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 10, 10, 15], "circle-color": "rgba(0,0,0,0)",
               "circle-stroke-color": c.fg, "circle-stroke-width": 2 } },
    { id: "g-vlabel", type: "symbol", source: "gauges", maxzoom: TOWN_ZOOM, filter: ["all", ["==", ["get", "b"], 3], picked],
      layout: { "text-field": ["get", "n"], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-anchor": "left",
                "text-offset": ["case", [">", ["get", "a"], 0], ["literal", [2.4, 0]], ["literal", [1.1, 0]]], "text-optional": true },
      paint: { "text-color": c.fg, "text-halo-color": c.card, "text-halo-width": 1.6 } },
    { id: "g-label", type: "symbol", source: "gauges", minzoom: TOWN_ZOOM,
      layout: { "text-field": ["get", "n"], "text-font": ["Noto Sans Regular"], "text-size": 11, "text-anchor": "top",
                "text-offset": ["match", ["get", "r"], 3, ["literal", [0, 1.25]], 2, ["literal", [0, 1.05]], ["literal", [0, 0.9]]], "text-optional": true, "symbol-sort-key": ["-", 0, ["get", "o"]] },
      paint: { "text-color": c.mut, "text-halo-color": c.card, "text-halo-width": 1.4, "text-opacity": ["case", picked, 1, 0.45] } },
  ];
}

function riverGaugeSpec(ids: number[], c: Colours): Spec {
  return { id: "g-riv", type: "circle", source: "gauges", filter: ["in", ["get", "id"], ["literal", ids]],
    paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 6, 10, 13], "circle-color": c.fg, "circle-opacity": 0.16 } };
}

function riverNameSpec(ids: number[], c: Colours): Spec {
  return { id: "g-rname", type: "symbol", source: "gauges", minzoom: 7, maxzoom: TOWN_ZOOM, filter: ["all", ["in", ["get", "id"], ["literal", ids]], ["!=", ["get", "b"], 3]] as FilterSpecification,
    layout: { "text-field": ["get", "n"], "text-font": ["Noto Sans Regular"], "text-size": 11, "text-anchor": "left", "text-offset": [1.4, 0], "text-optional": true, "symbol-sort-key": ["-", 0, ["get", "o"]] },
    paint: { "text-color": c.fg, "text-halo-color": c.card, "text-halo-width": 1.4 } };
}

function riverMarkSpecs(ids: number[], c: Colours, one = false): Spec[] {
  const filter: FilterSpecification = ["all", ["in", ["get", one ? "g" : "u"], ["literal", ids]], [">=", ["get", "n"], 0]];
  const z = (a: number, b: number, d: number): Expr => ["interpolate", ["linear"], ["zoom"], 5, a, 9, b, 12, d];
  const layout = { "line-cap": "round", "line-join": "round" }, source = { source: "rivers", "source-layer": LINE_LAYER }, [hi, hi2, sel] = one ? ONE_MARK : RIVER_MARK;
  return [
    { id: hi, type: "line", ...source, filter, layout, paint: { "line-color": c.fg, "line-opacity": 0.85, "line-width": z(6, 9, 11) } },
    { id: hi2, type: "line", ...source, filter, layout, paint: { "line-color": c.card, "line-width": z(4, 6.5, 8) } },
    { id: sel, type: "line", ...source, filter, layout: one ? { ...layout, "line-cap": "butt" } : layout,
      paint: { ...(one ? { "line-dasharray": ONE_DASH } : {}),
                "line-color": ["match", ["get", "n"], 1, c.lv[1], 2, c.lv[2], 3, c.lv[3], c.lv[0]],
               "line-width": ["interpolate", ["linear"], ["zoom"], ...[[5, 2, 3], [9, 3, 4.5], [12, 4, 5.5]].flatMap(([at, normal, more]) => [at, ["match", ["get", "n"], 0, normal, more]])] } },
  ];
}
const RIVER_MARK = ["rivers-hi", "rivers-hi2", "rivers-sel"], ONE_MARK = ["one-hi", "one-hi2", "one-sel"];

const riverOn = (keys: KeyItem[], ids: number[] | null): Expr | boolean => {
  const bands = keyBands(keys);
  return ids ? false : !keys.length ? true : bands.length ? ["in", ["get", "n"], ["literal", bands]] : false;
};
const riverWidth = (...at: number[][]): Expr => {
  const w = (v: number[]): Expr => ["match", ["get", "n"], 1, v[1], 2, v[2], 3, v[3], v[0]];
  return ["interpolate", ["linear"], ["zoom"], 5, w(at[0]), 9, w(at[1]), 12, w(at[2])];
};
function riverSpec(c: Colours, keys: KeyItem[], ids: number[] | null): Spec {
  const n: Expr = ["get", "n"], on = riverOn(keys, ids);
  return { id: "rivers", type: "line", source: "rivers", "source-layer": LINE_LAYER, filter: ["all", ["has", "u"], [">=", n, 0]],
    layout: { "line-cap": LINE_CAP, "line-join": LINE_JOIN, "line-sort-key": n },
    paint: {
      "line-color": ["case", on, ["match", n, 1, c.lv[1], 2, c.lv[2], 3, c.lv[3], c.lv[0]], c.grey],
      "line-opacity": ["case", on, 1, 0.3],
      "line-width": riverWidth(W_NAT, W_REG, W_NEAR),
    } };
}

function oneSpec(c: Colours, keys: KeyItem[], ids: number[] | null): Spec {
  const r = riverSpec(c, keys, ids);
  const thin = (v: number[]) => v.map((x) => x * ONE_WIDTH);
  return { ...r, id: "rivers-one", filter: ["all", ["has", "g"], [">=", ["get", "n"], 0]], layout: { ...r.layout, "line-cap": "butt" },
    paint: { ...r.paint, "line-opacity": ["case", riverOn(keys, ids), ONE_OPACITY, 0.3], "line-width": riverWidth(thin(W_NAT), thin(W_REG), thin(W_NEAR)), "line-dasharray": ONE_DASH } };
}

const div = (cls: string, text?: string) => { const d = document.createElement("div"); d.className = cls; if (text) d.textContent = text; return d; };

export function createGaugeMap(el: HTMLElement, o: GaugeMapOptions): GaugeMap {
  let map: MlMap | undefined, popup: MlPopup | undefined, Popup: typeof MlPopup | undefined;
  let Marker: typeof MlMarker | undefined, marker: MlMarker | undefined, pin: [number, number] | null = null;
  let popupGauge: number | null = null, hovered = -1, over: number | null = null, drawnRiver: number[] | null = null;
  let touching = false;
  let riverIds: number[] | null = null, camera: ((m: MlMap) => void) | null = null;
  let dead = false, styled = false, selected = -1, riversArmed = false;
  let data: MapData | null = null, summary: HourlySummary | null | undefined, states: Map<number, GaugeState> | null = null;
  let drawnStates: Map<number, GaugeState> | null = null;
  const lines = riverLines(o.only);
  let rivers: string | null = null, drawnRivers: string | null = null, riversWanted = false, riverStates: Map<number, GaugeState> | null = null;
  let keys: KeyItem[] = [], drawnKeys: KeyItem[] = [];
  let official: OfficialMarks | null = null, feed: Official | null = null, areaOpen = false, areasOn = false, settled = false;
  let zones: OfficialAreas | null = null;
  const byId = new Map<number, MapGauge>();
  let dark = isDark(), offTheme: (() => void) | null = null, iconsFor: boolean | null = null;
  const styleUrl = () => `https://tiles.openfreemap.org/styles/${dark ? "dark" : "positron"}`;
  const colours = (): Colours => {
    const css = getComputedStyle(el), v = (n: string) => css.getPropertyValue(n).trim();
    return { lv: [v("--river-normal"), v("--lv-raised"), v("--lv-high"), v("--lv-vhigh")], grey: v("--lv-dot"), card: v("--card"), fg: v("--fg"), mut: v("--mut") };
  };

  // No glyphs: the library then draws names in one of the browser's own fonts.
  let plain = false;
  let page: string | null = null;
  const plainStyle = (): StyleSpecification => ({ version: 8, sources: {},
    layers: [{ id: "background", type: "background", paint: { "background-color": getComputedStyle(el).getPropertyValue("--bg").trim() } }] });
  let waiting: ReturnType<typeof setTimeout> | undefined;
  const goPlain = () => { if (!map || styled || plain || dead) return; plain = true; setBase(); };
  const waitForBase = () => { clearTimeout(waiting); waiting = setTimeout(goPlain, STYLE_WAIT_MS); };
  const setBase = () => {
    styled = false;
    if (plain) page = null;
    if (plain) map!.setStyle(plainStyle(), { diff: false }); else { map!.setStyle(styleUrl(), { transformStyle: (_, s) => { page = pageColour(s); return slimStyle(s); } }); waitForBase(); }
  };

  const drawnSpecs = new Map<string, string>();
  const features = () => {
    const fc = gaugeFeatures(data!.gauges, states!, keys), on = riverIds && new Set(riverIds);
    if (on) for (const f of fc.features) if (!on.has(f.properties.id)) f.properties.m = 0;
    return fc;
  };
  const draw = () => {
    if (!map || !styled || dead) return;
    const c = colours();
    const put = (s: Spec, before?: string) => {
      const spec = JSON.stringify(s), was = drawnSpecs.get(s.id), there = map!.getLayer(s.id);
      drawnSpecs.set(s.id, spec);
      if (there && was === spec) return;                 // Setting even an equal filter makes the library re-tile the whole source.
      if (!there) { map!.addLayer(s as LayerSpecification, before && map!.getLayer(before) ? before : undefined); return; }
      map!.setFilter(s.id, s.filter ?? null);
      for (const [k, val] of Object.entries(s.paint ?? {})) map!.setPaintProperty(s.id, k, val);
      for (const [k, val] of Object.entries(s.layout ?? {})) map!.setLayoutProperty(s.id, k, val);
    };
    if (data && states) {
      if (!map.hasImage("rlo-u1") || iconsFor !== dark) { addIcons(map, c); iconsFor = dark; }
      const src = map.getSource("gauges") as { setData?: (d: unknown) => void } | undefined;
      if (!src) map.addSource("gauges", { type: "geojson", data: features() });
      else if (drawnStates !== states || drawnKeys !== keys || drawnRiver !== riverIds) src.setData?.(features());
      drawnStates = states; drawnKeys = keys; drawnRiver = riverIds;
      for (const s of gaugeSpecs(c, selected)) if (!o.only) put(s); else if (s.id !== "g-vlabel") put(s.id === "g-label" ? { ...s, minzoom: 0 } : s);
      drawOfficial(map, data.gauges, official, markShape(states), states, c.fg, c.card);
      if (riverIds) { put(riverGaugeSpec(riverIds, c), GAUGE_LAYERS[0]); if (!o.only) put(riverNameSpec(riverIds, c)); }
      else for (const l of ["g-riv", "g-rname"]) if (map.getLayer(l)) map.removeLayer(l);
      put({ id: "g-hov", type: "circle", source: "gauges", filter: ["==", ["get", "id"], hovered],
            paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 9, 10, 14], "circle-color": c.fg, "circle-opacity": 0.12, "circle-stroke-color": c.fg, "circle-stroke-width": 1.5 } });
      el.dataset.map = "ready";
      if (!riversArmed) { riversArmed = true; map.once("idle", () => { settled = true; wantRivers(); wantAreas(); }); }
    }
    if (riversWanted && data && states && riverStates !== states) {
      const at = riverStates = states;
      lines.at(at, data.issue).then((r) => { if (dead) return; if (r) { rivers = r; draw(); } else if (riverStates === at) riverStates = null; });
    }
    if (rivers) {
      const src = map.getSource("rivers") as { setTiles?: (t: string[]) => void } | undefined;
      if (!src) map.addSource("rivers", { type: "vector", tiles: [rivers], maxzoom: LINE_MAXZOOM });
      else if (drawnRivers !== rivers) src.setTiles?.([rivers]);
      if (!drawnRivers) map.once("idle", () => { if (map && !dead) map._fadeDuration = FADE_MS; });
      drawnRivers = rivers;
      const top = map.getLayer("g-riv") ? "g-riv" : GAUGE_LAYERS[0];
      put(riverSpec(c, keys, riverIds), top);
      if (riverIds) { const [hi, hi2, sel] = riverMarkSpecs(riverIds, c); put(hi, "rivers"); put(hi2, "rivers"); put(sel, top); }
      else for (const l of RIVER_MARK) if (map.getLayer(l)) map.removeLayer(l);
      const under = map.getLayer(RIVER_MARK[0]) ? RIVER_MARK[0] : "rivers";
      put(oneSpec(c, keys, riverIds), under);
      if (riverIds) for (const s of riverMarkSpecs(riverIds, c, true)) put(s, under);
      else for (const l of ONE_MARK) if (map.getLayer(l)) map.removeLayer(l);
      el.dataset.rivers = "1"; el.dataset.riversOne = "1";
    }
    const under = [RIVER_MARK[0], "rivers-one", "rivers", "g-riv", GAUGE_LAYERS[0]].find((l) => map!.getLayer(l));
    if (under) {
      const on = zones?.draw(map, c.fg, c.card, under) ?? false;
      if (on !== areasOn) { areasOn = on; o.onAreas?.(on); }
    }
  };

  const wantRivers = () => { if (!riversWanted) { riversWanted = true; draw(); } };
  const wantAreas = async () => {
    if (!map || !settled || !feed || dead) return;
    if (!zones) {
      const m = await import("./officialAreas").catch(() => null);
      if (!m || dead) return;
      if (!zones) { zones = m.officialAreas(() => draw()); zones.set(feed); }
    }
    const b = map.getBounds();
    zones.want([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], map.getZoom());
  };
  const restate = () => { if (data) { states = gaugeStates(data, summary, Date.now()); draw(); } };

  const select = (id: number | null) => {
    selected = id ?? -1;
    if (map?.getLayer("g-sel")) map.setFilter("g-sel", ["==", ["get", "id"], selected]);
  };
  const open = (at: [number, number], body: HTMLElement, onClose?: () => void) => {
    if (!map || !Popup) return;
    popup?.remove();
    popupGauge = null;
    const room = pad();
    const p = new Popup({ closeButton: true, maxWidth: "340px", offset: 10, padding: { ...room, bottom: room.bottom + 30 } })
      .setLngLat(at).setDOMContent(body).addTo(map);
    if (onClose) p.on("close", onClose);
    popup = p;
    const ro = new ResizeObserver(() => reveal(p));
    ro.observe(p.getElement());
    p.on("close", () => ro.disconnect());
    requestAnimationFrame(() => reveal(p));
  };

  const reveal = (p: MlPopup) => {
    if (!map || p !== popup || touching || !p.isOpen()) return;
    if (map.isMoving()) { map.once("moveend", () => reveal(p)); return; }   // measure at rest, never mid-ease
    const a = p.getElement().getBoundingClientRect(), c = map.getContainer().getBoundingClientRect(), r = pad(), M = 12;
    const x0 = c.left + Math.max(0, r.left) + M, x1 = c.right - Math.max(0, r.right) - M;
    const y0 = c.top + Math.max(0, r.top) + M, y1 = c.bottom - Math.max(0, r.bottom) - M;
    let dx = 0, dy = 0;
    if (a.right > x1) dx = a.right - x1;
    if (a.left - dx < x0) dx = a.left - x0;
    if (a.bottom > y1) dy = a.bottom - y1;
    if (a.top - dy < y0) dy = a.top - y0;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.panBy([dx, dy], { duration: still ? 0 : 300, easing: (t) => 1 - (1 - t) * (1 - t) });
  };

  const openGauge = (g: MapGauge) => {
    popup?.remove();
    select(g.id);
    o.onSelect(g.id);
  };

  const openReach = (at: [number, number], gauge: number, r: ReturnType<typeof reachPopup>) => {
    select(null);
    if (o.onRiver) o.onRiver(gauge); else o.onSelect(null);
    open(at, r.el, r.close);
    popupGauge = gauge;
  };
  const viewGauge = (id: number) => o.onViewGauge?.(id);
  const openRiver = (at: [number, number], p: { u: number; d: number; n: number; e: number }) =>
    openReach(at, p.u, reachPopup(byId.get(p.u), byId.get(p.d), p.n, !!p.e, at, viewGauge));

  const openOne = (at: [number, number], p: { g: number; s: "u" | "d"; n: number }) => {
    const g = byId.get(p.g);
    openReach(at, p.g, p.s === "u" ? reachPopup(undefined, g, p.n, false, at, viewGauge) : reachPopup(g, undefined, p.n, false, at, viewGauge));
  };

  const openArea = (at: [number, number], msgs: Message[]) => {
    select(null);
    o.onSelect(null);
    const r = zones!.popup(msgs);
    open(at, r.el, () => { areaOpen = false; r.close(); });
    areaOpen = true;
  };

  const gaugeAt = (pt: { x: number; y: number }): MapGauge | null => {
    if (!map) return null;
    const layers = GAUGE_LAYERS.filter((l) => map!.getLayer(l));
    if (!layers.length) return null;
    const hits = map.queryRenderedFeatures([[pt.x - TAP_PX, pt.y - TAP_PX], [pt.x + TAP_PX, pt.y + TAP_PX]], { layers });
    let best: MapGauge | null = null, bestCode = -2, bestDist = Infinity;
    for (const h of hits) {
      const g = byId.get(Number(h.properties.id));
      if (!g) continue;
      const code = Number(h.properties.o) + (riverIds?.includes(g.id) ? 100 : 0), q = map.project([g.lon, g.lat]), dist = Math.hypot(q.x - pt.x, q.y - pt.y);
      if (code > bestCode || (code === bestCode && dist < bestDist)) { best = g; bestCode = code; bestDist = dist; }
    }
    return best;
  };

  const awayFrom = (pt: { x: number; y: number }, geo: GeoJSON.Geometry): number => {
    const lines = geo.type === "LineString" ? [geo.coordinates] : geo.type === "MultiLineString" ? geo.coordinates : [];
    let best = Infinity;
    for (const l of lines) {
      const q = l.map((c) => map!.project([c[0], c[1]]));
      for (let i = 1; i < q.length; i++) {
        const dx = q[i].x - q[i - 1].x, dy = q[i].y - q[i - 1].y, t = Math.min(1, Math.max(0, ((pt.x - q[i - 1].x) * dx + (pt.y - q[i - 1].y) * dy) / (dx * dx + dy * dy || 1)));
        best = Math.min(best, Math.hypot(q[i - 1].x + t * dx - pt.x, q[i - 1].y + t * dy - pt.y));
      }
    }
    return best;
  };

  const onClick = (e: MapMouseEvent) => {
    if (!map) return;
    const g = gaugeAt(e.point);
    if (g) { openGauge(g); return; }
    if (o.only) { select(null); o.onSelect(null); return; }
    const lines = ["rivers", "rivers-one"].filter((l) => map!.getLayer(l));
    const hits = lines.length ? map.queryRenderedFeatures([[e.point.x - 6, e.point.y - 6], [e.point.x + 6, e.point.y + 6]], { layers: lines }) : [];
    // The nearest line, not the topmost: a brook can run beside a river.
    const f = hits.length > 1 ? hits.map((h) => ({ h, d: awayFrom(e.point, h.geometry) })).sort((a, b) => a.d - b.d)[0].h : hits[0];
    if (f?.layer.id === "rivers") openRiver([e.lngLat.lng, e.lngLat.lat], f.properties as { u: number; d: number; n: number; e: number });
    else if (f?.layer.id === "rivers-one") openOne([e.lngLat.lng, e.lngLat.lat], f.properties as { g: number; s: "u" | "d"; n: number });
    else if (f) {
      const box = div("pop");
      const b = document.createElement("b"); b.textContent = String(f.properties.label ?? "");
      box.append(b, ...(JSON.parse(String(f.properties.lines ?? "[]")) as string[]).map((t) => div("", t)));
      open([e.lngLat.lng, e.lngLat.lat], box);
    } else {
      const msgs = zones?.at(map, e.point) ?? [];
      if (msgs.length) openArea([e.lngLat.lng, e.lngLat.lat], msgs);
      else { popup?.remove(); select(null); o.onSelect(null); }
    }
  };

  const showPin = () => {
    marker?.remove(); marker = undefined;
    if (pin && map && Marker) marker = new Marker({ color: colours().fg }).setLngLat(pin).addTo(map);
  };
  const report = () => {
    if (!map || !o.onView) return;
    const b = map.getBounds(), c = map.getCenter();
    o.onView({ bounds: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], center: [c.lng, c.lat], zoom: map.getZoom() });
  };
  const move = (f: (m: MlMap) => void) => { if (map) f(map); else camera = f; };
  // An animation running when the style arrives is cut short, so jump until then.
  const glide = () => (styled ? 600 : 0);
  const pad = () => o.padding?.() ?? { top: 24, bottom: 24, left: 24, right: 24 };
  // An offset, because easeTo's padding would stay on the map after the move.
  const offset = (): [number, number] => { const p = pad(); return [(p.left - p.right) / 2, (p.top - p.bottom) / 2]; };

  const onScheme = () => { if (isDark() === dark) return; dark = isDark(); if (map) { popup?.remove(); setBase(); } };

  const hourly = loadHourlySummary().then((s) => { summary = s; return true; });
  (o.only ? Promise.resolve(o.only.map) : loadMapData()).then(async (d) => {
    const inTime = await Promise.race([hourly, new Promise<false>((ok) => setTimeout(() => ok(false), SUMMARY_GRACE_MS))]);
    if (dead) return;
    data = d;
    for (const g of d.gauges) byId.set(g.id, g);
    if (!states) restate(); else draw();
    if (!inTime) hourly.then(() => { if (!dead) restate(); });
  }).catch(() => { if (!dead) { el.dataset.map = "error: gauges"; o.onFail(); } });

  (async () => {
    if (!hasWebGL()) throw new Error("no WebGL");
    const ml = await import("maplibre-gl");
    if (dead) return;
    Popup = ml.Popup; Marker = ml.Marker;
    lines.serve(ml);
    el.dataset.map = "loading";
    const ratio = () => Math.min(window.devicePixelRatio || 1, MAX_RATIO);
    const box = o.only?.bbox ?? HOME_BOUNDS;
    map = new ml.Map({
      container: el,
      pixelRatio: ratio(),
      fadeDuration: 0,                                  // while things are still arriving, a fade redraws the whole map some twenty times
      transformRequest: (url) => ({ url: ownTile(url, location.origin) }),
      bounds: [[box[0], box[1]], [box[2], box[3]]],
      hash: o.hash ?? false,
      maxBounds: [[-26, 40], [22, 59]],
      fitBoundsOptions: { maxZoom: 12, padding: { top: 16, bottom: 16, left: 16, right: 16, ...o.padding?.() } },
      cooperativeGestures: o.cooperative,
      attributionControl: { compact: true },
    });
    map.on("resize", () => { if (map && map.getPixelRatio() !== ratio()) map.setPixelRatio(ratio()); });
    map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
    map.on("error", (e) => {
      if (styled) return;                               // a missed tile is not a failed map
      if (!plain) { goPlain(); return; }
      el.dataset.map = `error: ${e.error?.message ?? "unknown"}`;
      o.onFail();
    });
    map.on("style.load", () => { styled = true; el.style.backgroundColor = page ?? ""; draw(); });
    setBase();
    map.on("load", () => {
      el.dataset.tiles = "1";
      if (!o.only) return;
      const credit = el.querySelector(".maplibregl-ctrl-attrib");
      credit?.classList.remove("maplibregl-compact-show"); credit?.removeAttribute("open");
    });
    map.on("moveend", report);
    map.on("moveend", wantAreas);
    map.on("click", onClick);
    for (const [a, b] of [["dragstart", "dragend"], ["zoomstart", "zoomend"]] as const) {
      map.on(a, (e) => { if ((e as { originalEvent?: unknown }).originalEvent) touching = true; });
      map.on(b, () => { touching = false; });
    }
    let frame = 0;
    map.on("mousemove", (e) => {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; if (!map || dead) return;
        const g = gaugeAt(e.point), id = g?.id ?? null;
        const line = !g && !o.only && ["rivers", "rivers-one"].filter((l) => map!.getLayer(l));
        map.getCanvas().style.cursor = g || (line && line.length && map.queryRenderedFeatures([[e.point.x - 3, e.point.y - 3], [e.point.x + 3, e.point.y + 3]], { layers: line }).length) ? "pointer" : "";
        if (id !== over) { over = id; o.onHover?.(id); }
      });
    });
    map.on("mouseout", () => { if (over !== null) { over = null; o.onHover?.(null); } });
    offTheme = onTheme(onScheme);
    const first = camera as ((m: MlMap) => void) | null;
    if (first) { first(map); camera = null; }
    showPin();
    report();
  })().catch((e) => { if (!dead) { el.dataset.map = `error: ${e instanceof Error ? e.message : "no map"}`; o.onFail(); } });

  return {
    setStates: (s) => { if (s !== states && !(states && sameMarks(states, s))) { states = s; draw(); } },
    setKeys: (k) => { if (k.join() !== keys.join()) { keys = k; draw(); } },
    setOfficial: (m) => { if (m !== official) { official = m; draw(); } },
    setAreas: (f) => { if (f !== feed) { feed = f; if (areaOpen) popup?.remove(); zones?.set(f); draw(); wantAreas(); } },
    setSelected: (id) => { if ((id ?? -1) !== selected) { popup?.remove(); select(id); } },
    setHover: (id) => { hovered = id ?? -1; if (map?.getLayer("g-hov")) map.setFilter("g-hov", ["==", ["get", "id"], hovered]); },
    setRiver: (ids) => {
      const next = ids && ids.length ? ids : null;
      if (next === riverIds) return;
      if (popupGauge !== null && riverIds?.includes(popupGauge) && !next?.includes(popupGauge)) popup?.remove();
      else if (popup) { const p = popup; requestAnimationFrame(() => reveal(p)); }
      riverIds = next;
      if (riverIds) riversWanted = true;
      draw();
    },
    setPin: (at) => { pin = at; showPin(); },
    clearOf: (at, left, margin) => move((m) => {
      const { x, y } = m.project(at), h = m.getContainer().clientHeight;
      const dx = x < left + margin ? x - (left + margin) : 0, dy = y < margin ? y - margin : y > h - margin ? y - (h - margin) : 0;
      if (dx || dy) m.panBy([dx, dy], { duration: glide() });
    }),
    flyTo: (at, minZoom) => move((m) => m.easeTo({ center: at, zoom: Math.max(m.getZoom(), minZoom), offset: offset(), duration: glide() })),
    fitBox: (b) => move((m) => m.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: pad(), maxZoom: 12, duration: glide() })),
    remove: () => {
      dead = true;
      clearTimeout(waiting);
      offTheme?.();
      popup?.remove(); marker?.remove();
      map?.remove(); lines.remove();
      el.style.backgroundColor = "";
      delete el.dataset.map; delete el.dataset.rivers; delete el.dataset.riversOne; delete el.dataset.tiles;
    },
  };
}

