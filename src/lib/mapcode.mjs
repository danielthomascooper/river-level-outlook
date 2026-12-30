// Plain JavaScript because scripts/build-data.mjs imports it too.

import { controlledM, mayOnDay } from "./controlled.mjs";

/** @param {number | null | undefined} p
 *  @returns {number | null} */
export function roundP(p) {
  if (p === null || p === undefined || Number.isNaN(p)) return null;
  if (p < 0.05) return 0;
  return Math.min(Math.round(p * 20) / 20, 0.95);
}

/** @type {("q90" | "q95" | "q99")[]} */
export const LEVEL_KEYS = ["q90", "q95", "q99"];
export const POSSIBLE = 0.3, LIKELY = 0.5;

// Codes are level * 10 + certainty: level 1 Raised, 2 High, 3 Very high; certainty 1 possible (30%+), 2 likely
// (50%+).
export const NONE = -1, BELOW = 0;

/** @param {{ p: Record<string, number | null>, usable: Record<string, boolean> } | null | undefined} lead
 *  @returns {number} */
export function dayCode(lead) {
  if (!lead) return NONE;
  for (let i = LEVEL_KEYS.length - 1; i >= 0; i--) {
    const q = LEVEL_KEYS[i];
    const r = lead.usable[q] ? roundP(lead.p[q]) : null;
    if (r !== null && r >= POSSIBLE) return (i + 1) * 10 + (r >= LIKELY ? 2 : 1);
  }
  return lead.usable.q90 && roundP(lead.p.q90) !== null ? BELOW : NONE;
}

const NOW = ["normal", "raised", "high", "very_high"];
/** @param {string | null | undefined} now
 *  @returns {number} */
export function nowCode(now) {
  const i = now ? NOW.indexOf(now) : -1;
  return i < 0 ? NONE : i === 0 ? BELOW : i * 10 + 2;
}

/** @param {{ id?: number, status: string, now_status?: string | null, level_now_m?: number | null, accuracy?: { chances: boolean } }} s
 *  @param {{ leads: { lead: number, p: Record<string, number | null>, usable: Record<string, boolean>, quantiles_m?: Record<string, number | null> }[] } | null | undefined} f
 *  @param {{ lead: number }[]} leadDays
 *  @returns {number[]} */
export function gaugeCodes(s, f, leadDays) {
  if (s.status !== "forecast" || !f) return [NONE, ...leadDays.map(() => NONE)];
  const top = controlledM(s.id);
  if (top !== null) {
    const m = s.level_now_m ?? null;
    return [m === null ? NONE : m > top ? 32 : BELOW, ...leadDays.map((d) => {
      const q = f.leads.find((l) => l.lead === d.lead)?.quantiles_m;
      return !q ? NONE : mayOnDay(q, top, s.accuracy?.chances !== false) ? 31 : BELOW;
    })];
  }
  return [nowCode(s.now_status), ...leadDays.map((d) => dayCode(f.leads.find((l) => l.lead === d.lead)))];
}

/** @param {number} code @returns {0 | 1 | 2 | 3} the level of a code, 0 when below Raised or nothing */
export const levelOf = (code) => /** @type {0 | 1 | 2 | 3} */ (code < 10 ? 0 : Math.floor(code / 10));
