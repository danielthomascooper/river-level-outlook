import { atText, nextHourlyAt } from "./answer.ts";
import { STALE_H } from "./hourly.ts";
import { peakLabel } from "./when.ts";

const HOUR = 3600e3;
const GRACE = HOUR / 2;
const DAILY_LATE = 26.75 * HOUR;

export interface LevelsTime {
  head: string;
  time: string | null;
  late: boolean;
  ahead: string;
}

const ago = (ms: number) => (ms < 48 * HOUR ? `${Math.max(1, Math.floor(ms / HOUR))} h ago` : `${Math.floor(ms / (24 * HOUR))} days ago`);

export function levelsTime(issue: string | null | undefined, observedTo: string, now: number | null): LevelsTime {
  if (now === null || issue === undefined) return { head: "Now", time: null, late: false, ahead: "Next 24 h" };
  const t = issue === null ? NaN : Date.parse(issue), age = now - t;
  if (age / HOUR <= STALE_H) {
    return now <= nextHourlyAt(issue!) + GRACE
      ? { head: "Now", time: `levels at ${atText(t, now)}`, late: false, ahead: "Next 24 h" }
      : { head: `Levels at ${atText(t, now)}`, time: ago(age), late: true, ahead: "Next 24 h" };
  }
  const old = now - Date.parse(observedTo);
  return { head: peakLabel(observedTo), time: ago(old), late: old > DAILY_LATE, ahead: "Forecast" };
}
