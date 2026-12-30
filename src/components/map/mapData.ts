"use client";
import { arrowOf, keyMatch, type GaugeState, type KeyItem } from "@/lib/gaugestate";
import type { MapData, MapGauge, RiverIndex } from "@/lib/mapview";
import { riverEntries, type RiverEntry } from "@/lib/riverpages";

let mapP: Promise<MapData> | null = null;
export function loadMapData(): Promise<MapData> {
  if (!mapP) {
    mapP = fetch("/data/v1/map.json").then((r) => { if (!r.ok) throw new Error("map.json"); return r.json() as Promise<MapData>; });
    mapP.catch(() => { mapP = null; });
  }
  return mapP;
}

export type GaugeFC = GeoJSON.FeatureCollection<GeoJSON.Point, { id: number; n: string; b: number; r: number; a: number; o: number; m: number }>;
// 0 to 3: a dot for the band now; 4: no reading; 5: no dot (Normal and rising).
export const markKind = (st: GaugeState | undefined) => (!st || st.now === null ? 4 : st.now === 0 && st.up ? 5 : st.now);
// b: band now, -1 unknown. r: markKind. a: arrowOf. o: priority for taps and labels. m: 1 when the key's picks
// include it.
export function gaugeFeatures(gauges: MapGauge[], states: Map<number, GaugeState>, keys: KeyItem[]): GaugeFC {
  return {
    type: "FeatureCollection",
    features: gauges.map((g) => {
      const st = states.get(g.id), now = st?.now ?? null, a = st ? arrowOf(st) : 0, up = a < 10 ? a : 0;
      const r = markKind(st), b = now ?? -1;
      return { type: "Feature", geometry: { type: "Point", coordinates: [g.lon, g.lat] },
               properties: { id: g.id, n: g.n ?? "", b, r, a, o: Math.max(b, up) * 2 + (up ? 1 : 0), m: keyMatch(st, keys) ? 1 : 0 } };
    }),
  };
}

const json = async <T,>(u: string): Promise<T> => { const r = await fetch(u); if (!r.ok) throw new Error(u); return (await r.json()) as T; };

let indexP: Promise<RiverIndex> | null = null;
export function loadRiversIndex(): Promise<RiverIndex> {
  if (!indexP) { indexP = json<RiverIndex>("/data/v1/rivers_index.json"); indexP.catch(() => { indexP = null; }); }
  return indexP;
}
let entriesP: Promise<RiverEntry[]> | null = null;
export function loadRiverEntries(): Promise<RiverEntry[]> {
  if (!entriesP) { entriesP = loadRiversIndex().then((ix) => riverEntries(ix.rivers)); entriesP.catch(() => { entriesP = null; }); }
  return entriesP;
}

export type Place = [string, number, number];
export interface Geo { out: Record<string, [number, number]>; places: Place[] }
let geoP: Promise<Geo> | null = null;
export function loadGeo(): Promise<Geo> {
  if (!geoP) {
    geoP = Promise.all([json<Geo["out"]>("/geo/outcodes.json"), json<Place[]>("/geo/places.json")]).then(([out, places]) => ({ out, places }));
    geoP.catch(() => { geoP = null; });
  }
  return geoP;
}
