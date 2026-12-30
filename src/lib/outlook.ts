import { THRESHOLDS, type LeadForecast, type ThresholdKey } from "./types";
import { band, fmtM, fmtP, fmtRange, roundP, type Band } from "./format";

const shown = (l: LeadForecast | undefined, q: ThresholdKey) => (l && l.usable[q] ? roundP(l.p[q]) : null);

export const peakText = (l: LeadForecast) =>
  `most likely peak ${fmtM(l.quantiles_m.q50)} (9 in 10 chance between ${fmtRange(l.quantiles_m.q05, l.quantiles_m.q95)})`;

export function describeDay(l: LeadForecast, labels: Record<ThresholdKey, string>): { text: string; band: Band } {
  const qs = [...THRESHOLDS].reverse();
  const at = (min: number) => qs.find((q) => (shown(l, q) ?? -1) >= min);
  const likely = at(0.5);
  if (likely) {
    const i = THRESHOLDS.indexOf(likely);
    const up = THRESHOLDS[i + 1];
    const more = up && (shown(l, up) ?? 0) >= 0.3 ? `, and could reach ${labels[up]} (${fmtP(l.p[up])})` : "";
    return { text: `likely to go above ${labels[likely]} (${fmtP(l.p[likely])})${more}`, band: band(l.p[likely]) };
  }
  const could = at(0.3);
  if (could) return { text: `could go above ${labels[could]} (${fmtP(l.p[could])})`, band: band(l.p[could]) };
  if (shown(l, "q90") === null) return { text: peakText(l), band: "na" };
  const r = shown(l, "q90") ?? 0;
  if (r >= 0.1) return { text: `small chance of going above ${labels.q90} (${fmtP(l.p.q90)})`, band: band(l.p.q90) };
  return { text: `not expected to go above ${labels.q90} (${fmtP(l.p.q90)})`, band: "b0" };
}
