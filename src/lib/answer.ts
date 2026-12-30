// A fresh hourly forecast leads; the daily one speaks when there is none. No DOM, so npm test can run it as it is.
import { dayEnd, dayEnded, dayLabel, latestReading, localDateOf, localTime, type Trend } from "./when.ts";
import { FALL_MM, GONE_H, pathFall, STALE_H, type HourlyGauge } from "./hourly.ts";
import { roundP } from "./mapcode.mjs";
import { LIKELY_P, RISE_WORDING, type RiseWording } from "./gaugestate.ts";
import type { LeadForecast } from "./types";

const HOUR = 3600e3, DAY = 86400e3;
// m
export const FLAT = 0.02;
// m
export const PAST = 0.05;
const COULD = 0.3;
const SMALL = 0.1;

export type BandIx = 0 | 1 | 2 | 3;
export const BAND_NAMES = ["Normal", "Raised", "High", "Very high"] as const;
const KEYS = ["q90", "q95", "q99"] as const;

export type Part = string | { b: BandIx } | { s: string };
export interface Line { parts: Part[]; text: string }

export interface GaugeIn {
  thr: (number | null)[];
  record?: { m: number; date: string | null } | null;
  daily: { m: number | null; observedTo: string };
  recent?: { date: string; m: number }[];
  leads: LeadForecast[];
  held?: { head: string; why: string; faulty?: boolean } | null;
  chances: boolean;
  hourly: HourlyGauge | null;
  usable: number[];
}

export interface Level { m: number; t: number | null; band: BandIx | null; label: string; hourly: boolean; live?: boolean }
export interface Peak { m: number; lo: number | null; hi: number | null; t: number | null; past: boolean; label: string; day?: boolean }
export interface High { m: number; lo: number; hi: number; from: number; to: number }
export interface Card {
  date: string; label: string; m: number; lo: number | null; hi: number | null; band: BandIx | null;
  when: string | null;
  from: "daily" | "hourly";
}
export interface Answer {
  speaks: "hourly" | "daily" | "none";
  level: Level | null;
  trend: Trend | null;
  lines: Line[];
  peak: Peak | null;
  high: High | null;
  cards: Card[];
  stale: boolean;
  dailyHeld: boolean;
}

export function bandOf(m: number | null | undefined, thr: (number | null)[]): BandIx | null {
  if (m === null || m === undefined || thr[0] === null || thr[0] === undefined) return null;
  let b = 0;
  for (let i = 0; i < 3; i++) {
    const t = thr[i];
    if (t === null || t === undefined) break;
    if (m >= t) b = i + 1;
  }
  return b as BandIx;
}

export const bandAt = (m: number | null, thr: (number | null)[], top: number | null): BandIx | null =>
  top === null ? bandOf(m, thr) : m === null ? null : m > top ? 3 : 0;

const f2 = (v: number) => (v < 0 ? `−${(-v).toFixed(2)}` : v.toFixed(2));
const m2 = (v: number) => `${f2(v)} m`;
export const range2 = (lo: number, hi: number) => `${f2(lo)}–${f2(hi)} m`;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const weekday = (d: string) => WEEKDAYS[new Date(`${d}T12:00:00Z`).getUTCDay()];
const shift = (d: string, k: number) => new Date(Date.parse(`${d}T12:00:00Z`) + k * DAY).toISOString().slice(0, 10);
const monthYear = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;

export function atText(t: number, now: number): string {
  const d = localDateOf(t), today = localDateOf(now), time = localTime(t);
  if (d === today) return t > now && Number(time.slice(0, 2)) >= 18 ? `${time} tonight` : time;
  if (d === shift(today, 1)) return `${time} tomorrow`;
  if (d === shift(today, -1)) return `${time} yesterday`;
  return `${time} ${weekday(d)}`;
}

function onDay(date: string, now: number, until = false): string {
  const l = dayLabel(date, now);
  return l === "Today" ? "today" : l.startsWith("To ") ? `${until ? "until" : "by"} ${l.slice(3)}` : `on ${l}`;
}
function closedDay(date: string, now: number): string {
  return date === shift(localDateOf(now), -1) ? "yesterday" : date === localDateOf(now) ? "today" : `on ${weekday(date)}`;
}

const line = (...parts: Part[]): Line => ({
  parts, text: parts.map((p) => (typeof p === "string" ? p : "b" in p ? BAND_NAMES[p.b] : p.s)).join(""),
});
const bandWord = (b: BandIx): Part => (b === 0 ? BAND_NAMES[0] : { b });

// Issues at 04, 10, 16 and 22 UTC appear about an hour later; the 22:00 one takes 90 minutes, as the EA feed
// pauses at night.
export function nextHourlyAt(issue: string): number {
  const t = Date.parse(issue);
  const next = t + 6 * HOUR;
  return new Date(next).getUTCHours() === 22 ? next + 1.5 * HOUR : next + HOUR;
}

// Interpolated from 0 at the issue through the 6, 12 and 24 h chances.
export function firstHour(p: HourlyGauge["p"], k: number): number | null {
  if (!p) return null;
  const pts: [number, number][] = [[0, 0], [6, p["6"][k] ?? 0], [12, p["12"][k] ?? 0], [24, p["24"][k] ?? 0]];
  for (let i = 1; i < pts.length; i++) {
    const [h0, p0] = pts[i - 1], [h1, p1] = pts[i];
    if (p1 >= COULD) return Math.max(1, Math.ceil(p1 === p0 ? h0 : h0 + ((COULD - p0) / (p1 - p0)) * (h1 - h0)));
  }
  return null;
}

interface HView {
  issue: number; made: number; t0: number; n: number; tEnd: number;
  m: number[]; lo50: number[]; hi50: number[]; lo90: number[]; hi90: number[];
  base: number;
  t: (i: number) => number;
  obs: { t: number; m: number }[];
}
function hview(h: HourlyGauge, fallback: number): HView | null {
  const f = h.fc;
  if (!f) return null;
  const k = (a: number[]) => a.map((v) => v / 1000);
  const t0 = Date.parse(f.t0), n = f.m.length;
  return {
    issue: Date.parse(h.issue), made: Date.parse(h.made), t0, n, tEnd: t0 + (n - 1) * HOUR,
    m: k(f.m), lo50: k(f.lo50), hi50: k(f.hi50), lo90: k(f.lo90), hi90: k(f.hi90),
    base: h.now !== null ? h.now / 1000 : fallback, t: (i) => t0 + i * HOUR,
    obs: h.obs.l.flatMap((v, i) => (v === null ? [] : [{ t: Date.parse(h.obs.t0) + i * HOUR, m: v / 1000 }])),
  };
}

export function hourlyAge(h: HourlyGauge | null, now: number): { use: boolean; fresh: boolean } {
  if (!h) return { use: false, fresh: false };
  const age = (now - Date.parse(h.issue)) / HOUR;
  return { use: age <= GONE_H, fresh: age <= STALE_H };
}

const trendOf = (d: number): Trend => (d >= FLAT ? "rising" : d <= -FLAT ? "falling" : "steady");

export function answer(g: GaugeIn, now: number, wording: RiseWording = RISE_WORDING): Answer {
  const thr = g.thr;
  const age = hourlyAge(g.hourly, now);
  const h = age.use ? g.hourly : null;
  const stale = !!h && !age.fresh;
  const dailyHeld = !!g.held;
  const leads = dailyHeld ? [] : g.leads.filter((l) => !dayEnded(l.date, now) && l.quantiles_m.q50 !== null);
  const obsTo = Date.parse(g.daily.observedTo);

  // Never a held gauge's daily figure: it may be the fault.
  const r = h ? latestReading(h.obs.t0, h.obs.l) : null;
  let level: Level | null = null, readTrend: Trend | null = null;
  if (r && r.t >= obsTo - 6 * HOUR) {
    const m = r.mm / 1000;
    level = { m, t: r.t, band: bandOf(m, thr), hourly: true, label: now - r.t <= 2 * HOUR ? `now ${m2(m)}` : `${m2(m)} at ${atText(r.t, now)}` };
    readTrend = r.trend;
  } else if (g.daily.m !== null && !dailyHeld) {
    level = { m: g.daily.m, t: null, band: bandOf(g.daily.m, thr), hourly: false, label: `${m2(g.daily.m)} to ${localTime(obsTo)}` };
  }
  if (g.held?.faulty && (!h || h.held)) { level = null; readTrend = null; }

  const fc = h && !h.held && !stale && level ? hview(h, level.m) : null;
  const base: Answer = { speaks: "none", level, trend: null, lines: [], peak: null, high: null, cards: [], stale, dailyHeld };
  if (fc && h) return { ...base, ...fromHourly(g, h, fc, level!, leads, now, wording) };
  if (leads.length && level) return { ...base, ...fromDaily(g, level, readTrend, leads, now) };
  return { ...base, ...fromNothing(g, level, readTrend) };
}

const stateLine = (level: Level, trend: Trend | null): Line => {
  const head: Part = level.band === null ? { s: m2(level.m) } : bandWord(level.band);
  return trend ? line(head, `, ${trend}`) : line(head);
};

const recordNote = (g: GaugeIn, m: number): Part[] =>
  g.record && m > g.record.m ? [" · ", { s: "highest on record here" }, ` (was ${m2(g.record.m)}${g.record.date ? `, ${monthYear(g.record.date)}` : ""})`] : [];

const rangeTo = (lo: number, hi: number) => `${f2(lo)} to ${m2(hi)}`;
export const highLine = (h: High): Line => line("Highest in the next 24 h: most likely ", { s: m2(h.m) }, " ", `(${rangeTo(h.lo, h.hi)})`);

function fromHourly(g: GaugeIn, h: HourlyGauge, fc: HView, level: Level, leads: LeadForecast[], now: number,
                    wording: RiseWording): Partial<Answer> {
  const thr = g.thr, cur = level.band;
  const trend = trendOf(fc.m[Math.min(2, fc.n - 1)] - fc.base);
  const lines: Line[] = [stateLine(level, trend)];

  // The model's own 24-hour maximum, not the top of the hourly line: each hour's most likely level allows for the
  // peak coming earlier or later, so the line runs lower than the peak.
  let iMax = 0;
  for (let i = 1; i < fc.n; i++) if (fc.m[i] > fc.m[iMax]) iMax = i;
  const w24 = h.wmax?.["24"];
  const lineRises = fc.m[iMax] >= fc.base + FLAT;
  let day: High | null = null;
  if (w24) {
    const m = Math.max(w24[1] / 1000, ...fc.m.slice(0, 24));
    day = { m, lo: Math.min(w24[0] / 1000, m), hi: Math.max(w24[2] / 1000, m), from: fc.issue, to: fc.issue + 24 * HOUR };
  }
  const dayRises = !!day && day.m >= fc.base + FLAT;
  let peak: Peak | null = null;
  const fromDay = dayRises && (iMax < 24 || !lineRises || fc.m[iMax] <= day!.m);
  if (fromDay) peak = { m: day!.m, lo: day!.lo, hi: day!.hi, t: lineRises ? fc.t(iMax) : null, past: false, label: `peak ${m2(day!.m)}`, day: true };
  else if (lineRises) peak = { m: fc.m[iMax], lo: fc.lo90[iMax], hi: fc.hi90[iMax], t: fc.t(iMax), past: false, label: `peak ${m2(fc.m[iMax])}` };
  const passed = fromDay && peak!.t !== null && peak!.t <= now;
  let could = false;

  if (cur !== null) {
    let chance: { k: BandIx; t: number; p: number } | null = null;
    if (h.p) {
      for (let k = 3; k > cur; k--) {
        const p24 = h.p["24"][k - 1], rp = roundP(p24);
        if (g.usable[k - 1] !== 1 || thr[k - 1] === null || thr[k - 1] === undefined || rp === null || rp < COULD) continue;
        const hr = h.first && h.first.b === k && h.first.h !== null ? h.first.h : firstHour(h.p, k - 1) ?? 24;
        chance = { k: k as BandIx, t: fc.issue + hr * HOUR, p: rp };
        could = true;
        break;
      }
    }
    const km = peak ? bandOf(peak.m, thr) : null;
    if (km !== null && km > cur && (!chance || km >= chance.k)) {
      const i = fc.m.findIndex((v) => v >= (thr[km - 1] as number));
      const t = i >= 0 ? fc.t(i) : null;
      lines.push(t === null ? line("Most likely reaches ", { b: km }, " within 24 hours")
        : t > now ? line("Most likely reaches ", { b: km }, ` around ${atText(t, now)}`)
        : line("Most likely ", { b: km }, ` since about ${atText(t, now)}`));
    } else if (chance) {
      lines.push(wording === "by"
        ? line(chance.t > now ? "Could reach " : "Could have reached ", { b: chance.k }, ` by ${atText(chance.t, now)}`)
        : line(wording === "tiered" && chance.p >= LIKELY_P - 1e-9 ? "Likely to reach " : "Could reach ", { b: chance.k }, " within 24 hours"));
    } else if (cur >= 1) {
      const f = pathFall(h, cur), mm = h.fc!.m, top = h.thr[cur - 1] as number;
      let below = mm.findIndex((v) => v <= top - FALL_MM);
      while (below > 0 && mm[below - 1] < top) below--;
      const t = f && f.b === cur - 1 ? f.at : below >= 0 ? fc.t(below) : null;
      lines.push(t === null ? line("Most likely ", { b: cur }, " for the next 3 days")
        : t > now ? line("Below ", { b: cur }, ` by about ${atText(t, now)}`) : line("Most likely below ", { b: cur }, ` since about ${atText(t, now)}`));
    } else if (h.p && g.usable[0] === 1) {
      const rp = roundP(h.p["24"][0]);
      lines.push(rp !== null && rp >= SMALL ? line("Small chance of reaching ", { b: 1 }, " in the next 24 hours") : line("Not expected to reach ", { b: 1 }));
    } else {
      lines.push(line("Most likely stays ", bandWord(0)));
    }
  }

  if (passed) {
    lines.push(line("Most likely peaked at ", { s: m2(peak!.m) }, ` (${rangeTo(peak!.lo!, peak!.hi!)})`));
  } else if (fromDay) {
    lines.push(highLine(day!));
  } else if (peak) {
    const ahead = peak.t! > now;
    lines.push(line(ahead ? "Peak most likely " : "Most likely peaked at ", { s: m2(peak.m) }, " around ", { s: atText(peak.t!, now) },
      ...(peak.lo !== null && peak.hi !== null ? [` · could ${ahead ? "be" : "have been"} ${range2(peak.lo, peak.hi)}`] : [])));
  } else {
    const past = pastPeak(g, h, fc.base, now);
    if (past) {
      peak = { m: past.m, lo: null, hi: null, t: past.t, past: true, label: `peak ${m2(past.m)}` };
      lines.push(line("Peaked at ", { s: m2(past.m) }, past.t !== null ? ` around ${atText(past.t, now)}` : ` ${closedDay(past.date!, now)}`, ...recordNote(g, past.m)));
    } else if (day) {
      lines.push(highLine(day));
    }
  }
  const high = day && !passed && (dayRises || could) ? day : null;
  return { speaks: "hourly", trend, lines, peak, high, cards: cardsFor(g, leads, fc, peak, now) };
}

function pastPeak(g: GaugeIn, h: HourlyGauge, base: number, now: number): { m: number; t: number | null; date: string | null } | null {
  const t0 = Date.parse(h.obs.t0);
  let best: { m: number; t: number | null; date: string | null } | null = null;
  h.obs.l.forEach((v, i) => { if (v !== null && (!best || v / 1000 > best.m)) best = { m: v / 1000, t: t0 + i * HOUR, date: null }; });
  for (const d of g.recent ?? []) {
    if (dayEnd(d.date) > t0 && dayEnd(d.date) <= now && (!best || d.m > best.m + 0.005)) best = { m: d.m, t: null, date: d.date };
  }
  return best && (best as { m: number }).m >= base + PAST ? best : null;
}

function fromDaily(g: GaugeIn, level: Level, readTrend: Trend | null, leads: LeadForecast[], now: number): Partial<Answer> {
  const thr = g.thr, cur = level.band;
  const first = leads[0].quantiles_m.q50 as number;
  const trend = level.hourly ? readTrend : trendOf(first - level.m);
  const lines: Line[] = [stateLine(level, trend)];
  const seq = leads.map((l) => bandOf(l.quantiles_m.q50, thr));

  if (cur !== null) {
    let could: { k: BandIx; date: string } | null = null;
    if (g.chances) {
      for (let k = 3; k > cur && !could; k--) {
        const q = KEYS[k - 1];
        const d = leads.find((l) => l.usable[q] && (roundP(l.p[q]) ?? -1) >= COULD);
        if (d) could = { k: k as BandIx, date: d.date };
      }
    }
    const km = Math.max(...seq.map((b) => b ?? 0));
    if (could && could.k > km) {
      lines.push(line("Could reach ", { b: could.k }, ` ${onDay(could.date, now)}`));
    } else if (cur === 0 && km === 0 && g.chances && leads.every((l) => l.usable.q90 && l.p.q90 !== null)) {
      const small = leads.find((l) => (roundP(l.p.q90) ?? 0) >= SMALL);
      lines.push(small ? line("Small chance of reaching ", { b: 1 }, ` ${onDay(small.date, now)}`) : line("Not expected to reach ", { b: 1 }));
    } else {
      const parts: Part[] = ["Most likely ", bandWord(seq[0] ?? 0)];
      if (seq.every((b) => b === seq[0])) parts.push(leads.length === 1 ? ` ${onDay(leads[0].date, now, true)}` : ` for the next ${leads.length} days`);
      else {
        parts.push(` ${onDay(leads[0].date, now, true)}`);
        for (let i = 1; i < seq.length; i++) {
          if (seq[i] === seq[i - 1]) continue;
          const l = dayLabel(leads[i].date, now);
          parts.push(l === "Today" ? ", then " : ", ", bandWord(seq[i] ?? 0), l === "Today" ? "" : ` from ${l}`);
        }
      }
      lines.push(line(...parts));
    }
  }

  if (g.daily.m !== null) {
    const date = shift(g.daily.observedTo.slice(0, 10), -1);
    const rec = recordNote(g, g.daily.m);
    lines.push(line(first < g.daily.m - FLAT ? "Peaked at " : "Highest ", { s: m2(g.daily.m) }, ` ${closedDay(date, now)}`,
      ...(rec.length ? rec : [g.chances ? " · daily peaks shown" : " · chances are not published here"])));
  }

  let peak: Peak | null = null;
  const top = leads.reduce((a, l) => ((l.quantiles_m.q50 as number) > (a.quantiles_m.q50 as number) ? l : a), leads[0]);
  const tm = top.quantiles_m.q50 as number;
  if (tm >= level.m + FLAT) peak = { m: tm, lo: top.quantiles_m.q05, hi: top.quantiles_m.q95, t: null, past: false, label: `peak ${m2(tm)}` };
  return { speaks: "daily", trend, lines, peak, cards: cardsFor(g, leads, null, null, now) };
}

function fromNothing(g: GaugeIn, level: Level | null, readTrend: Trend | null): Partial<Answer> {
  const head = g.held ? g.held.head.replace("No daily forecast", "No forecast") : "No forecast today";
  const lines: Line[] = [];
  if (level) lines.push(stateLine(level, readTrend));
  lines.push(line(head));
  if (g.held) lines.push(line(g.held.why));
  return { speaks: "none", trend: readTrend, lines };
}

// A card must not contradict the answer, so where the hourly forecast covers a day to its close and disagrees with
// the daily one, the hourly figures are used.
export function cardsFor(g: GaugeIn, leads: LeadForecast[], fc: HView | null, peak: Peak | null, now: number): Card[] {
  return leads.map((l) => {
    const q = l.quantiles_m, m = q.q50 as number;
    let card: Card = { date: l.date, label: dayLabel(l.date, now), m, lo: q.q05, hi: q.q95, band: bandOf(m, g.thr), when: null, from: "daily" };
    if (!fc) return card;
    const start = Date.parse(`${l.date}T09:00:00Z`), end = dayEnd(l.date);
    if (fc.tEnd < end - HOUR) return card;
    const s = Math.max(start, fc.issue);
    const pts: { t: number; m: number; i: number }[] = [];
    if (start <= fc.issue) {
      for (const o of fc.obs) if (o.t >= start && o.t < fc.issue) pts.push({ t: o.t, m: o.m, i: -2 });
      pts.push({ t: fc.issue, m: fc.base, i: -1 });
    }
    for (let i = 0; i < fc.n; i++) { const t = fc.t(i); if (t >= s && t < end) pts.push({ t, m: fc.m[i], i }); }
    if (!pts.length) return card;
    let top = pts[0];
    for (const p of pts) if (p.m > top.m) top = p;

    // An approximation: the export has no per-day window maximum.
    let hm = top.m;
    const idx = pts.filter((p) => p.i >= 0).map((p) => p.i);
    let lo = idx.length ? Math.max(...idx.map((i) => fc.lo90[i])) : hm;
    let hi = idx.length ? Math.max(...idx.map((i) => fc.hi90[i])) : hm;
    const ahead = peak && !peak.past && peak.t !== null ? peak : null;
    const inDay = !!ahead && ahead.t! >= s && ahead.t! < end;
    if (inDay) { hm = ahead!.m; lo = ahead!.lo ?? lo; hi = ahead!.hi ?? hi; }
    lo = Math.min(lo, hm); hi = Math.max(hi, hm);
    const hb = bandOf(hm, g.thr);
    const ceiling = Math.max(ahead ? ahead.m : Math.max(fc.base, ...fc.m), hm);
    if (inDay || hb !== card.band || card.m > ceiling + FLAT) card = { ...card, m: hm, lo, hi, band: hb, from: "hourly" };

    const spread = Math.max(...pts.map((p) => p.m)) - Math.min(...pts.map((p) => p.m));
    const unknown = card.from === "daily" && top.i < 0 && card.m > top.m + FLAT;
    if (spread >= FLAT && !unknown) {
      card.when = top.i === -1 ? "highest now" : top.i === -2 ? `highest ${localTime(top.t)}` : top === pts[0] ? "highest early"
        : top === pts[pts.length - 1] ? "highest late" : `highest ${localTime(top.t)}`;
    }
    return card;
  });
}
