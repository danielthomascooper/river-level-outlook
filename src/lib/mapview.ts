export interface MapGauge {
  id: number;
  n: string | null;
  r: string | null;
  lat: number;
  lon: number;
  s: number[];           // map codes: last 24 h, day 1, day 2, day 3
  w: number;
  h?: 1;
}
export interface MapData { schema: string; issue: string; observed_to: string; days: string[]; gauges: MapGauge[] }

// est 1: some gauges could not be placed on the channel, and only the first o are in order.
export interface RiverGroup { id: string; name: string; label: string; g: number[]; bbox: [number, number, number, number]; est: 0 | 1; o?: number }
export interface RiverIndex { schema: string; issue: string; rivers: RiverGroup[] }

export const TOWN_ZOOM = 10;

export interface View { bounds: [number, number, number, number]; center: [number, number]; zoom: number }
export const HOME_BOUNDS: View["bounds"] = [-5.8, 49.9, 1.8, 55.85];
export const HOME_VIEW: View = { bounds: HOME_BOUNDS, center: [-2, 52.875], zoom: 5 };

const RAD = Math.PI / 180;
export function kmBetween(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const x = (lon2 - lon1) * RAD * Math.cos(((lat1 + lat2) / 2) * RAD), y = (lat2 - lat1) * RAD;
  return 6371 * Math.hypot(x, y);
}

export const NO_DAILY = "No daily forecast", NO_CHANCES = "Level forecast only";

export function neighbours(rivers: RiverGroup[], id: number): { river: RiverGroup; up: number | null; down: number | null } | null {
  const river = rivers.find((r) => r.g.includes(id));
  if (!river || river.g.length < 2) return null;
  const known = river.est ? river.o ?? 0 : river.g.length, i = river.g.indexOf(id);
  if (i >= known) return null;
  return { river, up: i > 0 ? river.g[i - 1] : null, down: i + 1 < known ? river.g[i + 1] : null };
}
