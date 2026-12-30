"use client";
// Two gauges' levels are on different datums, so each gets its own chart rather than an interpolated one.
import "@/components/gauge/gauge.css";
import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { captionText, GaugeChart, useGaugeView, viewInOf } from "@/components/gauge/GaugeView";
import { useGauge } from "@/components/gaugeData";
import type { StationDetail } from "@/lib/types";

export interface ReachEnd { id: number; title: string; word: "Upstream" | "Downstream" }

export function mountReachChart(el: HTMLElement, ends: ReachEnd[], first: number, onView: (id: number) => void): () => void {
  const root = createRoot(el);
  root.render(<ReachChart ends={ends} first={first} onView={onView} />);
  return () => root.unmount();
}

function ReachChart({ ends, first, onView }: { ends: ReachEnd[]; first: number; onView: (id: number) => void }) {
  const [i, setI] = useState(first);
  const g = ends[i];
  const d = useGauge(g.id);
  return (
    <>
      {ends.length > 1 && (
        <div className="seg rc-seg" role="group" aria-label="Chart of">
          {ends.map((x, k) => <button key={x.id} type="button" aria-pressed={k === i} onClick={() => setI(k)}>{x.word}</button>)}
        </div>
      )}
      <p className="rc-name"><span>{g.title}</span><button type="button" className="rc-view" aria-label={`View gauge: ${g.title}`} onClick={() => onView(g.id)}>View gauge</button></p>
      {d.state === "ok" ? <Chart key={g.id} d={d.data} /> : d.state === "loading" ? <div className="rc-wait" aria-busy="true" /> : null}
    </>
  );
}

function Chart({ d }: { d: StationDetail }) {
  const vin = useMemo(() => ({ ...viewInOf(d), feed: null }), [d]);
  const v = useGaugeView(vin);
  if (!v.ready) return <div className="rc-wait" aria-busy="true" />;
  return <GaugeChart td={v.td} caption={captionText(v)} spans={false} />;
}
