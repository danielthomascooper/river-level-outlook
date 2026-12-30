import type { Band } from "./gaugestate.ts";
import type { MapData } from "./mapview.ts";
import type { DayBand } from "./strip.ts";

export interface RowGauge {
  id: number;
  n: string;
  c: number[];
  m: number | null;
  b: Band | null;
  d: DayBand[];
  h?: number;
  j?: { id: number; n: string; c: number[] }[];
}
export interface RiverRowsData { rows: RowGauge[]; loose: RowGauge[]; days: string[]; observedTo: string; generatedAt: string }

export interface LineFile { features: { properties: { u: number; d: number; w: number }; c: number[] }[] }
export interface OneFile { features: { properties: { g: number; s: "u" | "d" }; c: number[] }[] }
export interface RiverMapData { map: MapData; rivers: LineFile; state: number[]; one: OneFile; bbox: [number, number, number, number] }
export const LINE_LAYER = "l", LINE_MAXZOOM = 16;
