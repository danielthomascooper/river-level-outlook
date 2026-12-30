import { atText, BAND_NAMES, bandOf, range2, type Peak } from "./answer.ts";
import { CONTROLLED_TO } from "./controlled.mjs";
import { fmtDate, fmtDay } from "./format.ts";
import { freshText, type Fresh } from "./fresh.ts";
import type { HourlyGauge } from "./hourly.ts";
import type { LeadForecast } from "./types.ts";

export interface ChartIn {
  now: number;
  thr: (number | null)[];
  top?: number | null;
  hourly: HourlyGauge | null;
  live?: { t: number; m: number }[] | null;
  fresh?: Fresh | null;
  daily: { date: string; m: number }[];
  leads: LeadForecast[];
  peak: (Peak & { day?: boolean }) | null;
  heldSince?: string | null;
}

export function chartText(d: ChartIn, from: number): string {
  const t0 = d.hourly ? Date.parse(d.hourly.obs.t0) : 0;
  const read = [...(d.hourly?.obs.l ?? []).flatMap((v, i) => (v === null ? [] : [{ t: t0 + i * 3600e3, m: v / 1000 }])), ...(d.live ?? [])]
    .filter((o) => o.t >= from);
  const daily = d.daily.filter((o) => Date.parse(`${o.date}T21:00:00Z`) >= from);
  const say = (m: number) => { const b = d.heldSince ? null : bandOf(m, d.thr); return `${m.toFixed(2)} m${b === null ? "" : `, ${BAND_NAMES[b]}`}`; };
  const out = ["River level chart"];
  const last = read[read.length - 1], lastDay = daily[daily.length - 1];
  if (last) out.push(`${d.now - last.t <= 2 * 3600e3 ? "Now" : "Latest reading"} ${say(last.m)}, at ${atText(last.t, d.now)}`);
  else if (lastDay) out.push(`Latest daily highest ${say(lastDay.m)}, ${fmtDay(lastDay.date)}`);
  const ms = [...read, ...daily].map((o) => o.m);
  if (ms.length > 1) out.push(`Readings shown ${range2(Math.min(...ms), Math.max(...ms))}`);
  if (d.hourly?.fc) {
    if (d.fresh) out.push(freshText(d.hourly.issue, d.fresh));
    const p = d.peak;
    if (p && !p.past && p.t !== null) out.push(`${p.day ? `Highest in the next 24 hours, most likely ${say(p.m)}` : `Most likely peak ${say(p.m)}, around ${atText(p.t, d.now)}`}${p.lo !== null && p.hi !== null ? `, 9 in 10 range ${range2(p.lo, p.hi)}` : ""}`);
    else out.push("No higher peak forecast");
  } else {
    const top = d.leads.filter((l) => l.quantiles_m.q50 !== null).sort((a, b) => (b.quantiles_m.q50 as number) - (a.quantiles_m.q50 as number))[0];
    if (top) {
      const { q05, q50, q95 } = top.quantiles_m;
      out.push(`Highest forecast day ${fmtDay(top.date)}, most likely ${say(q50 as number)}${q05 !== null && q95 !== null ? `, 9 in 10 range ${range2(q05, q95)}` : ""}`);
    } else out.push("No forecast");
  }
  if (d.heldSince) out.push(`Gauge fault since ${fmtDate(d.heldSince)}`);
  const raised = d.thr[0];
  if (raised !== null && raised !== undefined) out.push(`Raised starts at ${raised.toFixed(2)} m`);
  if (d.top !== null && d.top !== undefined) out.push(`${CONTROLLED_TO} ${d.top.toFixed(2)} m`);
  return `${out.join(". ")}.`;
}
