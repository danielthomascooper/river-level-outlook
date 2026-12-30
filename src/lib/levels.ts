import { chanceOver } from "./controlled.mjs";
import type { LeadForecast } from "./types";

const PTS: [keyof LeadForecast["quantiles_m"], number][] = [
  ["q05", 0.05], ["q25", 0.25], ["q50", 0.5], ["q75", 0.75], ["q95", 0.95], ["q99", 0.99],
];

export function chanceAbove(q: LeadForecast["quantiles_m"], level: number): number | null {
  const v = PTS.map(([k, p]) => [q[k], p] as const).filter((x): x is [number, number] => x[0] !== null && x[0] !== undefined && Number.isFinite(x[0]));
  if (v.length < 3) return null;
  return chanceOver(v as [number, number][], level);
}

export function placeInRange(q: LeadForecast["quantiles_m"], level: number): string | null {
  const lo = q.q05, hi = q.q95;
  if (lo === null || lo === undefined || hi === null || hi === undefined) return null;
  return level > hi ? "above the forecast range" : level < lo ? "below the forecast range" : "inside the forecast range";
}
