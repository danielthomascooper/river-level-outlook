// Gauges whose level hardly moves, because a lock or weir holds it or springs feed it. Raised and Very high are
// centimetres apart there, so they get no bands, only whether the level is above its usual range.
import { CONTROLLED_M } from "./controlledlevels.mjs";

export const CONTROLLED = "Steady level";
export const ABOVE = "Above its usual range";
export const CONTROLLED_TO = "Usual range to";
export const MAY = "May rise above its usual range within 24 h";
// 30% as displayed, before rounding to the nearest 5%
const MAY_P = 0.275;

/** @param {number | null | undefined} id
 *  @returns {number | null} */
export const controlledM = (id) => (id === null || id === undefined ? null : CONTROLLED_M[id] ?? null);

/** @param {number} id
 *  @param {{ q90: number | null, q95: number | null, q99: number | null } | null | undefined} t
 *  @returns {(number | null)[]} */
export const thrOf = (id, t) => (controlledM(id) !== null ? [null, null, null] : [t?.q90 ?? null, t?.q95 ?? null, t?.q99 ?? null]);

/** Linear between the points; each tail runs twice the length of the last gap.
 * @param {[number, number][]} points @param {number} level @returns {number} */
export function chanceOver(points, level) {
  const xs = points.map((p) => p[0]).sort((a, b) => a - b), n = xs.length;
  const x = [xs[0] - 2 * (xs[1] - xs[0]), ...xs, xs[n - 1] + 2 * (xs[n - 1] - xs[n - 2])], p = [0, ...points.map((q) => q[1]), 1];
  if (level <= x[0]) return 1;
  if (level >= x[n + 1]) return 0;
  const i = x.findIndex((v) => level <= v);
  return 1 - (x[i] === x[i - 1] ? p[i] : p[i - 1] + ((level - x[i - 1]) / (x[i] - x[i - 1])) * (p[i] - p[i - 1]));
}

const DAY_PTS = /** @type {const} */ ([["q05", 0.05], ["q25", 0.25], ["q50", 0.5], ["q75", 0.75], ["q95", 0.95], ["q99", 0.99]]);
/** @param {Record<string, number | null | undefined> | null | undefined} q the day's percentiles (m)
 *  @param {number} m @param {boolean} chances the gauge's chances are vouched for
 *  @returns {boolean} */
export function mayOnDay(q, m, chances) {
  if (!q) return false;
  const pts = /** @type {[number, number][]} */ (DAY_PTS.flatMap(([k, p]) => (typeof q[k] === "number" ? [[q[k], p]] : [])));
  return chances && pts.length >= 3 ? chanceOver(pts, m) >= MAY_P : typeof q.q50 === "number" && q.q50 > m;
}

/** @param {{ held: number, p?: unknown, wmax?: Record<string, number[]> } | null | undefined} f
 *  @param {number} m @returns {boolean | null} */
export function mayWithin24(f, m) {
  const w = f && !f.held ? f.wmax?.["24"] : undefined;
  if (!w) return null;
  return f?.p ? chanceOver([[w[0], 0.05], [w[1], 0.5], [w[2], 0.95]], m * 1000) >= MAY_P : w[1] > m * 1000;
}
