"use client";
import { useId, useState } from "react";
import { useHourly, useWidth } from "@/components/gauge/hooks";
import { useGaugeState } from "@/components/gauge/Mark";
import StatusRow from "@/components/gauge/StatusRow";
import { useLive } from "@/components/gauge/useLive";
import Timeline, { hasContent, SPANS, type Span, type TimelineData } from "@/components/gauge/Timeline";
import ChartWindows from "@/components/ChartWindows";
import { useNow } from "@/components/RelDay";
import { answer, atText, bandOf, hourlyAge, nextHourlyAt, type Answer, type Line } from "@/lib/answer";
import { ABOVE, CONTROLLED, controlledM, MAY, mayWithin24, thrOf } from "@/lib/controlled.mjs";
import { withPath } from "@/lib/gaugestate";
import { adjustToReading, FRESH_ON, freshText, highOutrun, TIDAL } from "@/lib/fresh";
import type { HourlyGauge } from "@/lib/hourly";
import { heldLine } from "@/lib/format";
import { feedOf, hourlySeries, mergeSeries, newerReading, trendOf, type Feed } from "@/lib/live";
import type { LeadForecast, StationDetail } from "@/lib/types";
import { dayEnded, observedToOf } from "@/lib/when";

export interface GaugeViewProps {
  id: number;
  thr: (number | null)[];
  record: { m: number; date: string | null } | null;
  daily: { m: number | null; observedTo: string };
  observed: { date: string; m: number }[];
  leads: LeadForecast[];
  held: { head: string; why: string; faulty?: boolean } | null;
  heldSince: string | null;
  chances: boolean;
  generatedAt: string;
  liveUrl: string | null;
  nearest: { id: number; title: string } | null;
  codes: number[];
  days: string[];
  feed: Feed | null;
}

const HOUR = 3600e3;

function Words({ l }: { l: Line }) {
  return <>{l.parts.map((p, i) => typeof p === "string" ? <span key={i}>{p}</span>
    : "b" in p ? <span key={i} className={`bw bw${p.b}`}>{["Normal", "Raised", "High", "Very high"][p.b]}</span>
    : <b key={i}>{p.s}</b>)}</>;
}

export type GaugeViewIn = Pick<GaugeViewProps, "id" | "thr" | "record" | "daily" | "observed" | "leads" | "held" | "heldSince" | "chances" | "generatedAt" | "feed">;

export function viewInOf(d: StationDetail): GaugeViewIn {
  const s = d.station, held = s.status === "held" ? heldLine(s) : null;
  const observedTo = observedToOf(d.issue);
  return {
    id: s.id, thr: thrOf(s.id, s.thresholds_m),
    record: s.record_m !== null ? { m: s.record_m, date: s.record_date } : null,
    daily: { m: held ? null : s.level_now_m ?? null, observedTo },
    observed: d.observed.filter((o) => o.level_max_m !== null).map((o) => ({ date: o.date, m: o.level_max_m as number })),
    leads: held ? [] : d.forecast?.leads ?? [],
    held: held ? { head: held.head, why: held.why, faulty: held.group === "Sensor faults" || /looked wrong/.test(s.held_reason ?? "") } : null,
    heldSince: held ? s.held_since ?? null : null,
    chances: s.accuracy?.chances !== false,
    generatedAt: observedTo,
    feed: held ? null : feedOf(s),
  };
}

export function useGaugeView(p: GaugeViewIn): { ready: boolean; now: number; a: Answer; drawH: HourlyGauge | null; td: TimelineData } {
  const { files, waited } = useHourly(p.id);
  const clock = useNow();
  const ready = clock !== null && (files !== undefined || waited);
  const now = clock ?? Date.parse(p.generatedAt);
  const hourly = files?.gauge ?? null;
  const usable = Array.isArray(files?.summary?.usable) ? files.summary.usable : [1, 1, 0];
  const a: Answer = answer({
    thr: p.thr, record: p.record, daily: p.daily, recent: p.observed.slice(-4), leads: p.leads, held: p.held,
    chances: p.chances, hourly, usable,
  }, now);
  const age = hourlyAge(hourly, now);
  const drawH = age.use ? hourly : null;
  const leads = p.held ? [] : p.leads.filter((l) => !dayEnded(l.date, now));
  const live = useLive(p.feed, drawH);
  const newest = a.level ? newerReading(a.level.t, live?.pts) : null;
  const fresh = newest !== null;
  const movedR = fresh && FRESH_ON && !TIDAL.has(p.id) ? adjustToReading(drawH, live!.pts, now) : null;
  const moved = movedR && typeof movedR === "object" ? movedR : null;
  const shown: Answer = newest ? {
    ...a,
    level: { ...a.level!, m: newest.m, t: newest.t, band: bandOf(newest.m, p.thr), hourly: true, live: true },
    trend: trendOf(mergeSeries(hourlySeries(drawH?.obs), live!.pts)) ?? a.trend,
    high: a.high && newest.m <= a.high.m && !(moved && highOutrun(moved, a.high)) ? a.high : null,
  } : a;
  const td = { id: p.id, now, thr: p.thr, top: controlledM(p.id), hourly: drawH, live: fresh ? live!.pts : null, fresh: moved, stale: a.stale, daily: p.observed, leads, heldSince: p.heldSince, peak: a.peak, high: shown.high };
  return { ready, now, a: shown, drawH, td };
}

export function updatedText(v: ReturnType<typeof useGaugeView>, p: Pick<GaugeViewIn, "daily" | "generatedAt">): string {
  const { drawH, a, now } = v;
  if (drawH && !drawH.held) {
    const next = nextHourlyAt(drawH.issue);
    return `Updated ${atText(Date.parse(drawH.made), now)}${!a.stale && next > now ? ` · next about ${atText(Math.round(next / HOUR) * HOUR, now)}` : ""}`;
  }
  const next = Date.parse(p.daily.observedTo) + 25 * HOUR;
  return `Updated ${atText(Date.parse(p.generatedAt), now)}${next > now ? ` · next about ${atText(next, now)}` : ""}`;
}

export function forecastText({ td, now }: ReturnType<typeof useGaugeView>): string | undefined {
  if (!td.hourly?.fc) return undefined;
  return td.fresh ? freshText(td.hourly.issue, td.fresh) : `Forecast from ${atText(Date.parse(td.hourly.issue), now)}`;
}

export function captionText(v: ReturnType<typeof useGaugeView>): string {
  const { drawH, a, td } = v, m = a.level?.m ?? null, top = controlledM(td.id);
  const own = top === null || m === null ? "" : m > top ? ABOVE : mayWithin24(drawH, top) && !a.stale ? `${CONTROLLED}. ${MAY}` : CONTROLLED;
  return [own, ...a.lines.map((l) => l.text), drawH && drawH.obs.l.some((x) => x !== null)
    ? (() => { const l = drawH.obs.l.filter((x): x is number => x !== null); return `Hourly readings over the last 48 hours: from ${(Math.min(...l) / 1000).toFixed(2)} to ${(Math.max(...l) / 1000).toFixed(2)} m.`; })() : ""]
    .filter(Boolean).join(". ");
}

export function GaugeChart({ td, caption, forecast, updated, style, spans: switchable = true, windows = false }: {
  td: TimelineData; caption: string; forecast?: string; updated?: string; style?: React.CSSProperties;
  spans?: boolean;
  windows?: boolean;
}) {
  const spans = SPANS.filter((s) => hasContent(td, s.k)).slice(0, switchable ? undefined : 1);
  const [span, setSpan] = useState<Span>("5d");
  const sp = spans.some((s) => s.k === span) ? span : spans[0]?.k;
  const [cref, cw] = useWidth<HTMLElement>();
  const cap = useId();
  if (!sp) return null;
  return (
    <div className="gv-chart" style={style}>
      <div className="tl-head">
        {spans.length > 1 && (
          <div className="seg" role="group" aria-label="Time shown">
            {spans.map((s) => <button key={s.k} type="button" aria-pressed={s.k === sp} onClick={() => setSpan(s.k)}>{s.label}</button>)}
          </div>
        )}
      </div>
      <figure ref={cref}>
        {cw !== null ? <Timeline d={td} span={sp} width={cw} labelledBy={cap} /> : <div className="tl-room" />}
        <figcaption id={cap} className="sr">{caption}</figcaption>
      </figure>
      {windows && <ChartWindows td={td} span={sp} width={cw} />}
      {forecast && <p className="tl-upd tl-from">{forecast}</p>}
      {updated && <p className="tl-upd">{updated}</p>}
    </div>
  );
}

export default function GaugeView(p: GaugeViewProps) {
  const v = useGaugeView(p);
  const { ready, now, a, td } = v;
  const st = withPath(useGaugeState(p.id, p.codes, p.days), v.drawH, a.level?.band ?? null, now);
  const wait = ready ? undefined : { visibility: "hidden" as const };
  const roles = a.speaks === "none" && !a.level ? ["big", "facts", "facts"] : ["big", "then", "facts"];

  return (
    <>
      <div className="gv-hero" style={wait} aria-live="polite">
        {a.speaks === "none" || !a.level ? a.lines.map((l, i) => <p key={i} className={roles[i]}><Words l={l} /></p>) : (
          <StatusRow id={p.id} st={st} level={a.level} time={a.level.t !== null ? atText(a.level.t, now) : null} trend={a.trend} high={a.high} now={now} />
        )}
        {a.speaks === "none" && (p.liveUrl || p.nearest) && (
          <p className="facts">
            {p.liveUrl && <a href={p.liveUrl}>Live level&nbsp;›</a>}
            {p.liveUrl && p.nearest && " · "}
            {p.nearest && <a href={`/station/${p.nearest.id}`}>Nearest gauge: {p.nearest.title}&nbsp;›</a>}
          </p>
        )}
      </div>
      <GaugeChart td={td} caption={captionText(v)} forecast={forecastText(v)} updated={updatedText(v, p)} style={wait} windows />
      <DayCards a={a} held={a.speaks !== "none" && a.dailyHeld ? p.held : null} wait={wait} />
    </>
  );
}

function DayCards({ held, wait }: { a: Answer; held: GaugeViewProps["held"]; wait?: React.CSSProperties }) {
  if (held) return <p className="gv-days gv-held" style={wait}><b>{held.head}.</b> {held.why}</p>;
  return null;
}
