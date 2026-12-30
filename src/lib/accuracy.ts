// Figures count only rivers below the level when the forecast was made: one already above it is no test of a
// forecast.
import type { RiseCell, ThresholdKey } from "./types";

export type Tier = "likely" | "either";
export type Basis = "rise" | "all";
type Rate = { hit_rate: number | null; false_alarm_ratio: number | null };
export interface AccCell { lead: number; threshold: ThresholdKey; usable: boolean; band30: Rate; band50: Rate; rise?: RiseCell }
export interface Figure { caught: number; false: number }

const KEYS: ThresholdKey[] = ["q90", "q95", "q99"];

export interface Block {
  basis: Basis;
  leads: number[];
  rows: ThresholdKey[];
  partial: { q: ThresholdKey; leads: number[] }[];
  at: (q: ThresholdKey, lead: number, tier: Tier) => Figure | null;
}

export function blockOf(cells: AccCell[] | null | undefined): Block | null {
  const usable = (cells ?? []).filter((c) => c.usable);
  const whole = (r: Rate | undefined): r is { hit_rate: number; false_alarm_ratio: number } =>
    !!r && Number.isFinite(r.hit_rate) && Number.isFinite(r.false_alarm_ratio);
  const has = (r: { band30: Rate; band50: Rate } | undefined) => !!r && whole(r.band30) && whole(r.band50);
  const basis: Basis = usable.length > 0 && usable.every((c) => has(c.rise)) ? "rise" : "all";
  const good = basis === "rise" ? usable : usable.filter(has);
  if (!good.length) return null;
  const at = (q: ThresholdKey, lead: number, tier: Tier): Figure | null => {
    const c = good.find((x) => x.threshold === q && x.lead === lead);
    const r = c && (basis === "rise" ? c.rise! : c)[tier === "likely" ? "band50" : "band30"];
    return whole(r) ? { caught: r.hit_rate, false: r.false_alarm_ratio } : null;
  };
  const leads = [...new Set(good.map((c) => c.lead))].sort((a, b) => a - b);
  const of = (q: ThresholdKey) => leads.filter((l) => at(q, l, "likely"));
  return {
    basis, leads, at,
    rows: KEYS.filter((q) => of(q).length === leads.length),
    partial: KEYS.flatMap((q) => { const l = of(q); return l.length && l.length < leads.length ? [{ q, leads: l }] : []; }),
  };
}

export const risesOf = (cells: AccCell[] | null | undefined, q: ThresholdKey): number | null =>
  cells?.find((c) => c.lead === 1 && c.threshold === q)?.rise?.events ?? null;

export interface OfficialKind { events: number; shown: number; interval: [number, number]; one_gauge: number; quiet: number }
export interface OfficialCheck { winters: string[]; months: string; passed_high_any_message: number; alert: OfficialKind; warning: OfficialKind }

export function aboutShare(v: number): string {
  const near = [[1, 4], [1, 3], [1, 2], [2, 3], [3, 4], ...Array.from({ length: 9 }, (_, i) => [i + 1, 10])]
    .map(([a, b]) => ({ a, b, d: v - a / b })).sort((x, y) => Math.abs(x.d) - Math.abs(y.d) || x.b - y.b)[0];
  return `${near.d < -0.02 ? "almost" : near.d > 0.02 ? "just over" : "about"} ${near.a} in ${near.b}`;
}
