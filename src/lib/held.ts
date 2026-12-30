import { atText, bandOf, type BandIx } from "./answer.ts";
import { fmtDate, fmtDay } from "./format.ts";
import type { HourlyGauge } from "./hourly.ts";
import { dayEnd, latestReading, type Trend } from "./when.ts";

const DAY = 86400e3;
export const BAND_FOR = DAY, SHOWN_FOR = 7 * DAY;
export interface HeldReading { m: number; band: BandIx | null; time: string; trend: Trend | null }

export function heldReading(g: { thr: (number | null)[]; hourly: HourlyGauge | null; observed: { date: string; m: number }[]; faulty: boolean }, now: number): HeldReading | null {
  if (g.faulty) return null;
  const r = g.hourly ? latestReading(g.hourly.obs.t0, g.hourly.obs.l) : null;
  if (r && now - r.t <= SHOWN_FOR) {
    const m = r.mm / 1000, recent = now - r.t <= BAND_FOR;
    return { m, band: recent ? bandOf(m, g.thr) : null, time: atText(r.t, now), trend: recent ? r.trend : null };
  }
  const o = g.observed[g.observed.length - 1];
  return o && now - dayEnd(o.date) <= SHOWN_FOR ? { m: o.m, band: null, time: `highest ${fmtDay(o.date)}`, trend: null } : null;
}

export function heldShort(s: { held_public?: string | null; held_since?: string | null; held_reason?: string | null }, any: boolean): string {
  const r = s.held_reason ?? "", pub = s.held_public ?? "", weeks = /flow record unavailable/.test(r);
  const since = s.held_since ?? /(\d{4}-\d{2}-\d{2})/.exec(r)?.[1] ?? null;
  const why = weeks || /no flow reading|no rain-gauge data/.test(r) ? "some readings are missing"
    : /no complete level day/.test(r) ? "the latest day is incomplete"
    : /no level reading/.test(r) ? "the latest day's level is missing"
    : /looked wrong/.test(r) ? "today's readings look unreliable"
    : /change at the gauge/.test(pub) ? "the gauge itself seems to have changed"
    : /looks like a sensor fault/.test(pub) ? "likely sensor fault"
    : /sensor fault/.test(pub) ? "sensor fault" : "readings missing or faulty";
  return `No ${any ? "daily " : ""}forecast ${since ? `since ${fmtDate(since)}` : weeks ? "for several weeks" : "today"}: ${why}`;
}
