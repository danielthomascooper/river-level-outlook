"use client";
import { captionText, forecastText, GaugeChart, updatedText, useGaugeView, type GaugeViewProps } from "@/components/gauge/GaugeView";
import { useGaugeState } from "@/components/gauge/Mark";
import StatusRow from "@/components/gauge/StatusRow";
import { atText } from "@/lib/answer";
import { withPath, type GaugeState } from "@/lib/gaugestate";
import { heldReading } from "@/lib/held";

type View = ReturnType<typeof useGaugeView>;

export function HeldRow({ v, st, faulty }: { v: View; st: GaugeState | undefined; faulty: boolean }) {
  const { a, now, td, drawH } = v;
  const r = a.level ? { m: a.level.m, band: a.level.band, time: a.level.t !== null ? atText(a.level.t, now) : null, trend: a.trend }
    : heldReading({ thr: td.thr, hourly: drawH, observed: td.daily, faulty }, now);
  if (!r && (!st || st.now === null)) return <div className="gv-now"><span className="lvchip c0">No reading</span></div>;
  return <StatusRow id={td.id} st={withPath(st, drawH, r?.band ?? null, now)} level={r} time={r?.time ?? null} trend={r?.trend ?? null} now={now} />;
}

export default function HeldView({ why, whyDaily, ...p }: GaugeViewProps & {
  why: string; whyDaily: string;
}) {
  const v = useGaugeView(p);
  const st = useGaugeState(p.id, p.codes, p.days);
  const wait = v.ready ? undefined : { visibility: "hidden" as const };
  const none = v.a.speaks === "none";
  return (
    <>
      <div className="gv-hero" style={wait} aria-live="polite">
        <HeldRow v={v} st={st} faulty={!!p.held?.faulty} />
        <p className="facts">{none ? why : whyDaily}</p>
        {none && (p.liveUrl || p.nearest) && (
          <p className="facts">
            {p.liveUrl && <a href={p.liveUrl}>Live level&nbsp;›</a>}
            {p.liveUrl && p.nearest && " · "}
            {p.nearest && <a href={`/station/${p.nearest.id}`}>Nearest gauge: {p.nearest.title}&nbsp;›</a>}
          </p>
        )}
      </div>
      <GaugeChart td={v.td} caption={captionText(v)} forecast={forecastText(v)} updated={updatedText(v, p)} style={wait} windows />
    </>
  );
}
