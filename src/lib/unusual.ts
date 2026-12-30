import { bandOf } from "./answer.ts";
import { waterDayOf } from "./when.ts";

// Heights in mm, days as water days.
export interface History {
  from: string; to: string; n: number; p50: number;
  top: [string, number, 1?][];
  since: [string, number][];
  gaps: [string, string][];
  usual?: [number, number][];
  days?: number[];
  poor?: 1;
  season?: number[];
}
export interface UnusualIn {
  hist: History;
  thr: (number | null)[];
  observed: { date: string; m: number }[];
  readings: { t: number; m: number }[];
  level: number | null;
  forecast: { when: string; m: number; lo: number; hi: number }[];
}
export interface Fact { text: string; lead?: boolean; usual?: boolean }
export interface Unusual {
  facts: Fact[];
  strip: { now: number; usual: [number, number] | null; marks: { at: number; year: string }[]; text: string };
}

export const WINDOW = 7, TOL_M = 0.01, SINCE_DAYS = 30, RANK_YEARS = 5, MAX_RANK = 10, SEASON_SHARE = 0.9;
const NOW_M = 0.02;                          // m
const GAP_DAYS = 60, GAP_SHARE = 0.05, POOR_SHARE = 0.25;
const STALE_DAYS = 14;
const MARK_GAP = 0.13;
const DAY = 86400e3;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
const add = (d: string, n: number) => new Date(ms(d) + n * DAY).toISOString().slice(0, 10);
const days = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY);
const m2 = (v: number) => `${v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}`;
const nth = (n: number) => (n === 1 ? "Highest" : `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"} highest`);
const year = (h: History) => h.from.slice(0, 4);
const dayWords = (d: string, today: string) =>
  days(d, today) < 300 ? `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}` : `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
export const halfWords = (d: string) => `${Number(d.slice(8)) <= 15 ? "early" : "late"} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;

function missing(gaps: [string, string][], a: string, b: string): { share: number; longest: number } {
  let sum = 0, longest = 0;
  for (const [g0, g1] of gaps) {
    const n = days(g0 > a ? g0 : a, g1 < b ? g1 : b) + 1;
    if (n > 0) { sum += n; longest = Math.max(longest, n); }
  }
  return { share: sum / Math.max(days(a, b), 1), longest };
}

export function usualOn(usual: History["usual"] | null, day: string): [number, number] | null {
  const mm = usual?.[2 * (Number(day.slice(5, 7)) - 1) + (Number(day.slice(8)) <= 15 ? 0 : 1)];
  return mm ? [mm[0] / 1000, mm[1] / 1000] : null;
}

export function unusual(p: UnusualIn, now: number): Unusual | null {
  const h = p.hist, today = waterDayOf(now), start = add(today, 1 - WINDOW);
  const obs = [...p.observed].sort((a, b) => (a.date < b.date ? -1 : 1));
  // A reading counts once the next one bears it out: a lone bad one must not make a record.
  const read = p.readings.map((r, i, a) => ({ d: waterDayOf(r.t), m: Math.min(r.m, (a[i + 1] ?? a[i - 1] ?? r).m) }));
  const level = p.level ?? read[read.length - 1]?.m ?? null;
  if (level === null) return null;

  const event = [...obs.filter((o) => o.date > h.to).map((o) => ({ d: o.date, m: o.m })), ...read, ...h.since.map(([d, v]) => ({ d, m: v / 1000 }))].filter((x) => x.d >= start && x.d <= today);
  let x = read[read.length - 1]?.m ?? level, xDay = today;
  for (const e of event) if (e.m > x) { x = e.m; xDay = e.d; }
  const isNow = level >= x - NOW_M;
  const top = h.top.map(([d, v, q]) => ({ d, m: v / 1000, doubt: !!q })), best = top[0].m, mid = h.p50 / 1000;
  if (Math.max(x, level) > best + (best - mid) / 2) return null;

  const newer = obs.filter((o) => o.date > h.to && o.date < start);
  const gaps: [string, string][] = [...h.gaps];
  let prev = h.to;
  for (const o of [...obs.filter((q) => q.date > h.to).map((q) => q.date), today]) {
    if (days(prev, o) > STALE_DAYS) gaps.push([add(prev, 1), add(o, -1)]);
    if (o > prev) prev = o;
  }
  const last = (v: number) => {
    let d: string | null = null;
    for (const [q, w] of h.since) if (q < start && w / 1000 >= v - TOL_M && (d === null || q > d)) d = q;
    for (const o of newer) if (o.m >= v - TOL_M && (d === null || o.date > d)) d = o.date;
    return d;
  };
  const rank = (v: number) => {
    const over = top.filter((t) => t.d < start && t.m >= v - TOL_M), above = over.map((t) => t.d);
    if (over.some((t) => t.doubt)) return null;
    if (above.length >= h.top.length) return null;
    for (const o of newer) if (o.m >= v - TOL_M && above.every((d) => Math.abs(days(d, o.date)) >= 7)) above.push(o.date);
    return above.length + 1;
  };
  const long = !h.poor && days(h.from, today) / 365.25 >= RANK_YEARS;
  const stale = missing(gaps, h.to, today).longest >= STALE_DAYS;

  const usual = usualOn(h.usual, today);
  const facts: Fact[] = [];

  const sinceWords = (v: number, minDays: number): string | null => {
    const d = last(v);
    if (stale) return null;
    if (d === null) return long ? `highest in records since ${year(h)}` : null;
    if (days(d, today) < minDays) return null;
    const g = missing(gaps, d, today);
    if (g.share > POOR_SHARE) return null;
    return `highest ${g.longest > GAP_DAYS || g.share > GAP_SHARE ? "in our records " : ""}since ${dayWords(d, today)}`;
  };

  const notable = (bandOf(x, p.thr) ?? 0) >= 1 || (usual !== null && x > usual[1]);
  if (notable) {
    const w = sinceWords(x, SINCE_DAYS), r = long && !stale ? rank(x) : null;
    const when = isNow ? "" : `${m2(x)} m on ${dayWords(xDay, today)}: `;
    if (w) facts.push({ text: when + (when ? w : w[0].toUpperCase() + w.slice(1)), lead: true });
    if (r !== null && r > 1 && r <= MAX_RANK) {
      const t = `${nth(r)} peak in records since ${year(h)}`;
      facts.push({ text: w ? t : when + t, lead: true });
    }
  }
  const f = p.forecast.reduce<UnusualIn["forecast"][number] | null>((a, b) => (a && a.m >= b.m ? a : b), null);
  if (f && f.m > x + NOW_M && (bandOf(f.m, p.thr) ?? 0) >= 2 && f.m <= best + (best - mid) / 2) {
    const w = sinceWords(f.m, 365);
    if (w) facts.push({ text: `Forecast ${f.when}: likely ${m2(f.m)} m (${m2(f.lo)}–${m2(f.hi)} m), which would be the ${w}` });
  }
  if (usual) facts.push({ usual: true, text: `${level > usual[1] + TOL_M ? "Above the usual range" : "Usual"} for ${halfWords(today)}: ${m2(usual[0])}–${m2(usual[1])} m` });

  const n = season(p, today, read, stale);
  if (n) {
    const [r, hi, vh] = n.n;
    facts.push({ text: `${r || "No"} ${r === 1 ? "day" : "days"} at Raised or above since 1 October${n.usual !== null ? ` (usually ${n.usual} by now)` : ""}${
      hi && hi !== vh ? `, ${hi} at High or above` : ""}${vh ? `, ${vh} at Very high` : ""}` });
  }
  if (x <= best && !top[0].doubt) facts.push({ text: `Highest in ${h.poor ? "our " : ""}records since ${year(h)}: ${m2(best)} m, ${dayWords(top[0].d, today)}` });

  const lo = Math.min(usual ? usual[0] : mid, level), hi = Math.max(best, x), at = (v: number) => Math.min(1, Math.max(0, (v - lo) / Math.max(hi - lo, 0.001)));
  const marks: { at: number; year: string }[] = [];
  const named: string[] = [];
  for (const t of top.filter((q) => q.d < start && !q.doubt)) {
    if (marks.length === 3) break;
    if (marks.some((k) => Math.abs(k.at - at(t.m)) < MARK_GAP)) continue;
    marks.push({ at: at(t.m), year: t.d.slice(0, 4) });
    named.push(`${m2(t.m)} m in ${MONTHS[Number(t.d.slice(5, 7)) - 1]} ${t.d.slice(0, 4)}`);
  }
  return { facts, strip: { now: at(level), usual: usual ? [at(usual[0]), at(usual[1])] : null, marks,
    text: `Now ${m2(level)} m.${usual ? ` Usual for ${halfWords(today)}: ${m2(usual[0])} to ${m2(usual[1])} m.` : ""}${named.length ? ` Earlier peaks: ${named.join(", ")}.` : ""}` } };
}

function season(p: UnusualIn, today: string, read: { d: string; m: number }[], stale: boolean): { n: number[]; usual: number | null } | null {
  const h = p.hist, y = Number(today.slice(0, 4)) - (today.slice(5) < "10-01" ? 1 : 0), first = `${y}-10-01`;
  if (p.thr[0] === null || p.thr[0] === undefined || stale || !h.season) return null;
  const base = h.season[0] === y ? h.season : null, n = base ? base.slice(2, 5) : [0, 0, 0];
  let held = base ? base[1] : 0;
  const peaks = new Map<string, number>();
  const put = (d: string, m: number) => { if (d >= first && d <= today && !(base && d <= h.to)) peaks.set(d, Math.max(peaks.get(d) ?? -Infinity, m)); };
  for (const o of p.observed) put(o.date, o.m);
  const had = new Set(p.observed.map((o) => o.date));
  for (const r of read) if (!had.has(r.d)) put(r.d, r.m);
  held += peaks.size;
  for (const m of peaks.values()) { const b = bandOf(m, p.thr) ?? 0; for (let i = 0; i < b; i++) n[i]++; }
  const gone = days(first, today) + 1;
  if (held < SEASON_SHARE * gone) return null;
  let usual: number | null = null;
  if (h.days) {
    const i = 2 * ((Number(today.slice(5, 7)) + 2) % 12) + (Number(today.slice(8)) <= 15 ? 0 : 1);
    const end = Number(today.slice(8)) <= 15 ? `${today.slice(0, 8)}15` : add(`${today.slice(0, 8)}28`, 4).slice(0, 8) + "01";
    const e = end.endsWith("01") ? add(end, -1) : end, s = e.endsWith("-15") ? `${e.slice(0, 8)}01` : `${e.slice(0, 8)}16`;
    const a = i > 0 ? h.days[i - 1] : 0, b = h.days[i];
    usual = Math.round(a + ((b - a) * (days(s, today) + 1)) / (days(s, e) + 1));
  }
  return { n, usual };
}
