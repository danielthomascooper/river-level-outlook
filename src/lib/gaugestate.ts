// One state per gauge: its band now and any change forecast within 24 hours. The map, lists and pages all read it,
// so they cannot disagree.
import { ABOVE, CONTROLLED, controlledM, MAY, mayWithin24 } from "./controlled.mjs";
import { levelOf, roundP } from "./mapcode.mjs";
import { CHANCE_SETS, pathFall, STALE_H, type HourlyGauge, type HourlySummary } from "./hourly.ts";
import { dayLabel, liveFrom, localDateOf, localTime } from "./when.ts";

const HOUR = 3600e3, AHEAD = 24 * HOUR;
export type Band = 0 | 1 | 2 | 3;
export const BAND_NAMES = ["Normal", "Raised", "High", "Very high"] as const;
export type HourlyRow = HourlySummary["g"][number];

// map code certainty: 1 possible (30%+), 2 likely (50%+)
export const RISE_CERTAINTY: 1 | 2 = 2;

// In back-tests, rises worded "likely" (50%+) came true 70% of the time and "possible" (30 to 49%) 37%.
export type RiseWording = "by" | "within" | "tiered";
export const RISE_WORDING: RiseWording = "tiered";
export const LIKELY_P = 0.5;

export interface HourlyIn { issue: number; usable: number[]; row: HourlyRow; chances: boolean; file?: HourlyGauge }

export interface GaugeState {
  now: Band | null;
  up: Band;
  at: number | null;
  day: string | null;
  fall: Band | null;
  hourly: boolean;
  p?: number | null;
  ctl?: true;
}

export function hourlyRows(s: HourlySummary | null | undefined, now: number | null): Map<number, HourlyIn> | null {
  if (!s || now === null || !Array.isArray(s.g) || !((now - Date.parse(s.issue)) / HOUR <= STALE_H)) return null;
  let out = rowsMemo.get(s);
  if (!out) rowsMemo.set(s, (out = rowsOf(s)));
  return out;
}
const rowsMemo = new WeakMap<HourlySummary, Map<number, HourlyIn>>();
function rowsOf(s: HourlySummary): Map<number, HourlyIn> {
  const issue = Date.parse(s.issue), usable = Array.isArray(s.usable) ? s.usable : [0, 0, 0];
  const ends: [number, boolean][] = [];
  let k = 0;
  for (const [name, n] of Object.entries(s.sets ?? { main: s.g.length })) { k += n; ends.push([k, CHANCE_SETS.includes(name)]); }
  const out = new Map<number, HourlyIn>();
  s.g.forEach((row, i) => {
    const set = ends.find(([end]) => i < end);
    out.set(row[0], { issue, usable, row, chances: set ? set[1] : false, file: s.files?.get(row[0]) });
  });
  return out;
}

// h: undefined while the summary is loading, null when the gauge has no fresh row in it. now: null on the server.
export function gaugeState(s: number[], days: string[], h: HourlyIn | null | undefined, now: number | null, id?: number): GaugeState {
  const top = controlledM(id);
  if (top !== null) return controlledState(top, s, days, h, now);
  let band: Band | null = s[0] >= 0 ? levelOf(s[0]) : null;
  let up: Band = 0, at: number | null = null, day: string | null = null, hourly = false, p: number | null = null;
  const r = h && !h.row[5] && h.row[4] !== null && h.row[4] >= 0 && h.row[4] <= 3 ? h : null;
  if (r) { band = r.row[4] as Band; hourly = true; }
  const b0 = band ?? 0;
  const byHour = (k: number) => !!r && r.chances && !!r.usable[k - 1];
  if (r && r.chances) {
    const [, b, hh] = r.row, pb = r.row[6];
    if (b >= 1 && b <= 3 && byHour(b) && hh !== null && b > b0) {
      up = b as Band; at = r.issue + hh * HOUR; p = typeof pb === "number" && Number.isFinite(pb) ? pb : null;
    }
  }
  const first = liveFrom(days, now);
  // With an hourly forecast, the day under way does not count: its forecast peak may already have passed.
  const hasLine = !!h && !h.row[5];
  for (let i = hasLine ? first + 1 : first; i < Math.min(days.length, first + 2); i++) {
    const c = s[1 + i] ?? -1, l = levelOf(c);
    if (c >= 0 && c % 10 >= RISE_CERTAINTY && l > b0 && l > up && !byHour(l)) { up = l; at = null; day = days[i]; p = null; }
  }
  let fall: Band | null = null;
  if (!up && b0 > 0 && h && hasLine) {
    const f = h.row[7];
    if (Array.isArray(f) && f[0] >= 0 && f[0] < b0 && f[1] >= 1) { fall = f[0] as Band; at = h.issue + f[1] * HOUR; }
  } else if (!up && b0 > 0 && h !== undefined && days.length > 1 && first <= 1) {
    const c = s[2] ?? -1, lc = levelOf(c), likely = c >= 10 && c % 10 >= 2;
    if (c >= 0 && (lc < b0 || (lc === b0 && !likely))) { fall = (likely ? lc : Math.max(0, lc - 1)) as Band; day = days[1]; }
  }
  return { now: band, up, at, day, fall, hourly, p };
}

function controlledState(top: number, s: number[], days: string[], h: HourlyIn | null | undefined, now: number | null): GaugeState {
  const r = h && !h.row[5] && h.row[4] !== null && h.row[4] >= 0 ? h : null, f = r?.file ?? null;
  const st = { now: null, up: 0, at: null, day: null, fall: null, hourly: !!r, p: null, ctl: true } as GaugeState;
  if (f && f.now !== null) st.now = f.now > top * 1000 ? 3 : 0;
  else if (r && r.row[4]! < 3) st.now = 0;
  else st.now = s[0] >= 0 ? (levelOf(s[0]) === 3 ? 3 : 0) : r ? 0 : null;
  if (st.now === 3) return st;
  if (f) { if (mayWithin24(f, top)) { st.up = 3; st.at = r!.issue + AHEAD; } return st; }
  if (r && r.row[4]! < 2 && r.row[1] < 2) return st;
  const hasLine = !!h && !h.row[5], first = liveFrom(days, now);
  for (let i = hasLine ? first + 1 : first; i < Math.min(days.length, first + 2) && !st.up; i++) {
    if (levelOf(s[1 + i] ?? -1) === 3) { st.up = 3; st.day = days[i]; }
  }
  return st;
}

export const rowOf = (s: HourlySummary | null | undefined, id: number, now: number | null): HourlyIn | null | undefined =>
  s === undefined ? undefined : hourlyRows(s, now)?.get(id) ?? null;

export function withPath<S extends GaugeState | null | undefined>(st: S, file: HourlyGauge | null, band: Band | null, now: number | null): S | GaugeState {
  if (st?.ctl) return withFile(st, file, now);
  if (!st || now === null || !file?.fc || file.held || !((now - Date.parse(file.issue)) / HOUR <= STALE_H)) return st;
  const c = band ?? st.now;
  if (st.up && (c === null || c < st.up)) return st;
  const f = pathFall(file, c);
  return { ...st, up: 0, p: null, day: null, at: f ? f.at : null, fall: f ? f.b as Band : null };
}

function withFile(st: GaugeState, file: HourlyGauge | null, now: number | null): GaugeState {
  const top = controlledM(file?.id);
  if (top === null || now === null || !file?.fc || file.held || !((now - Date.parse(file.issue)) / HOUR <= STALE_H)) return st;
  const over = file.now !== null && file.now > top * 1000, w = mayWithin24(file, top), may = !over && w;
  if (w === null) return st;
  return { ...st, now: file.now === null ? st.now : over ? 3 : 0, up: may ? 3 : 0, day: null, at: may ? Date.parse(file.issue) + AHEAD : null };
}

// Memoised so the map and the panel get the same object back.
let memo: { data: unknown; sum: unknown; key: string; out: Map<number, GaugeState> } | null = null;
export function gaugeStates(data: { days: string[]; gauges: { id: number; s: number[] }[] }, sum: HourlySummary | null | undefined,
                            now: number | null): Map<number, GaugeState> {
  const rows = hourlyRows(sum, now);
  const key = `${liveFrom(data.days, now)}:${rows ? 1 : 0}${sum === undefined ? "?" : ""}`;
  if (memo && memo.data === data && memo.sum === (sum ?? null) && memo.key === key) return memo.out;
  const out = new Map<number, GaugeState>();
  for (const g of data.gauges) out.set(g.id, gaugeState(g.s, data.days, sum === undefined ? undefined : rows?.get(g.id) ?? null, now, g.id));
  memo = { data, sum: sum ?? null, key, out };
  return out;
}

export interface Mark { b: Band | null; up: Band; fall: Band | null; ctl?: true }
export const markOf = (st: GaugeState): Mark => ({ b: st.now, up: st.up, fall: st.fall, ...(st.ctl ? { ctl: true as const } : {}) });
export const ARROW_SCALE: Record<Band, number> = { 0: 1, 1: 1, 2: 1.15, 3: 1.32 };
export const controlledWords = (above: boolean, may: boolean) => (above ? ABOVE : may ? MAY : CONTROLLED);
export const bandName = (b: Band, controlled: boolean): string => (controlled ? controlledWords(b === 3, false) : BAND_NAMES[b]);
export const markText = (k: Mark | null) =>
  !k ? "Normal" : k.ctl && k.b !== null ? controlledWords(k.b === 3, k.up > 0) : `${k.b === null ? "no reading" : BAND_NAMES[k.b]}${k.up ? `, rising to ${BAND_NAMES[k.up]}`
    : k.fall !== null ? `, falling to ${BAND_NAMES[k.fall]}` : ""}`;

export const arrowOf = (st: GaugeState) => (st.up ? st.up : st.fall !== null ? 10 + st.fall : 0);

export function sameMarks(a: Map<number, GaugeState>, b: Map<number, GaugeState>): boolean {
  if (a.size !== b.size) return false;
  for (const [id, x] of a) { const y = b.get(id); if (!y || x.now !== y.now || x.up !== y.up || x.fall !== y.fall) return false; }
  return true;
}

export type KeyItem = "n" | "r" | "h" | "v" | "up" | "dn";
export const KEY_ITEMS: KeyItem[] = ["n", "r", "h", "v", "up", "dn"];
const KEY_BAND: Partial<Record<KeyItem, Band>> = { n: 0, r: 1, h: 2, v: 3 };
export const keyBands = (keys: KeyItem[]): Band[] => keys.flatMap((k) => (KEY_BAND[k] === undefined ? [] : [KEY_BAND[k]!]));
export function keyMatch(st: GaugeState | undefined, keys: KeyItem[]): boolean {
  if (!keys.length) return true;
  if (!st) return false;
  const bands = keyBands(keys), up = keys.includes("up"), dn = keys.includes("dn");
  const bandOk = !bands.length || (st.now !== null && bands.includes(st.now)) || (st.up > 0 && bands.includes(st.up))
    || (st.fall !== null && bands.includes(st.fall));
  const moveOk = (!up && !dn) || (up && st.up > 0) || (dn && st.fall !== null);
  return bandOk && moveOk;
}
export const keysOf = (v: string | null): KeyItem[] => {
  const got = (v ?? "").split(",");
  return KEY_ITEMS.filter((k) => got.includes(k));
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function whenText(st: GaugeState, now: number | null, wording: RiseWording = RISE_WORDING): string {
  if (st.at !== null) {
    if (st.up && wording === "within") return "within 24 h";
    if (st.up && wording === "tiered") return `${(roundP(st.p) ?? 0) >= LIKELY_P - 1e-9 ? "likely" : "possible"} within 24 h`;
    if (now !== null && st.at <= now) return "";
    const d = localDateOf(st.at);
    const wd = now !== null && d === localDateOf(now) ? "" : ` ${WEEKDAYS[new Date(`${d}T12:00:00Z`).getUTCDay()]}`;
    return `by ${localTime(st.at)}${wd}`;
  }
  if (!st.day) return "";
  const l = dayLabel(st.day, now), likely = st.up ? "likely " : "";
  return `${likely}${l === "Today" ? "today" : l.startsWith("To ") ? `by ${l.slice(3)}` : l}`;
}

export function stateWords(st: GaugeState, now: number | null, wording: RiseWording = RISE_WORDING): { main: string; band: Band; sub: string } {
  if (st.ctl && st.now !== null) return { main: controlledWords(st.now === 3, st.up > 0), band: st.now === 3 || st.up ? 3 : 0, sub: "" };
  if (st.up) return { main: `${BAND_NAMES[st.up]} ${whenText(st, now, wording)}`.trim(), band: st.up, sub: st.now === null ? "" : `${BAND_NAMES[st.now]} now` };
  if (st.now === null) return { main: "No reading", band: 0, sub: "" };
  if (st.now === 0) return { main: "Normal", band: 0, sub: "" };
  return { main: `${BAND_NAMES[st.now]} now`, band: st.now, sub: "" };
}

const eta = (st: GaugeState, now: number | null) =>
  st.at !== null ? (now !== null && st.at <= now ? now + AHEAD : st.at) : st.day ? Date.parse(`${st.day}T09:00:00Z`) + 12 * HOUR : Infinity;

export function panelLists<G extends { id: number; lat: number; lon: number }>(gauges: G[], states: Map<number, GaugeState>,
    bounds: [number, number, number, number], center: [number, number], now: number | null, keys: KeyItem[] = []): { rising: G[]; high: G[] } {
  const [w, s, e, n] = bounds;
  const kx = Math.cos((center[1] * Math.PI) / 180);
  const d = (g: G) => ((g.lon - center[0]) * kx) ** 2 + (g.lat - center[1]) ** 2;
  const rising: [G, GaugeState][] = [], high: [G, GaugeState][] = [];
  for (const g of gauges) {
    if (g.lon < w || g.lon > e || g.lat < s || g.lat > n) continue;
    const st = states.get(g.id);
    if (!st || !keyMatch(st, keys)) continue;
    if (st.up) rising.push([g, st]); else if (st.now) high.push([g, st]);
  }
  rising.sort(([a, x], [b, y]) => +!!y.ctl - +!!x.ctl || eta(x, now) - eta(y, now) || y.up - x.up || d(a) - d(b));
  high.sort(([a, x], [b, y]) => (y.now ?? 0) - (x.now ?? 0) || d(a) - d(b));
  return { rising: rising.map(([g]) => g), high: high.map(([g]) => g) };
}
