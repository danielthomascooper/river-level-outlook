"use client";
import { useEffect, useRef, useState } from "react";
import type { GaugeState } from "@/lib/gaugestate";
import type { ThresholdKey } from "@/lib/types";
import { createGaugeMap, type GaugeMap, type GaugeMapOptions } from "./gaugeMap";
import "maplibre-gl/dist/maplibre-gl.css";

export default function MapView({ states, labels, cooperative = false, className = "map", onSelect, onRiver, onViewGauge, onHover, onView, onAreas, onFail, onReady, hash = false, only, padding }: {
  states?: Map<number, GaugeState> | null;
  labels: Record<ThresholdKey, string>;
  cooperative?: boolean;
  className?: string;
  onSelect: (id: number | null) => void;
  onRiver?: GaugeMapOptions["onRiver"];
  onViewGauge?: GaugeMapOptions["onViewGauge"];
  onHover?: GaugeMapOptions["onHover"];
  onView?: GaugeMapOptions["onView"];
  onAreas?: GaugeMapOptions["onAreas"];
  onFail?: () => void;
  onReady?: (m: GaugeMap | null) => void;
  hash?: boolean;
  only?: GaugeMapOptions["only"];
  padding?: GaugeMapOptions["padding"];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const gm = useRef<GaugeMap | null>(null);
  const latest = useRef({ states, onSelect, onRiver, onViewGauge, onHover, onView, onAreas, onFail, onReady, padding });
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    latest.current = { states, onSelect, onRiver, onViewGauge, onHover, onView, onAreas, onFail, onReady, padding };
    if (states) gm.current?.setStates(states);
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const m = createGaugeMap(el, {
      labels, cooperative, hash, only,
      onFail: () => { setFailed(true); latest.current.onFail?.(); },
      onSelect: (id) => latest.current.onSelect(id),
      onRiver: (id) => latest.current.onRiver?.(id),
      onViewGauge: (id) => latest.current.onViewGauge?.(id),
      onHover: (id) => latest.current.onHover?.(id),
      onView: (v) => latest.current.onView?.(v),
      onAreas: (on) => latest.current.onAreas?.(on),
      padding: () => latest.current.padding?.() ?? { top: 24, bottom: 24, left: 24, right: 24 },
    });
    gm.current = m;
    if (latest.current.states) m.setStates(latest.current.states);
    latest.current.onReady?.(m);
    return () => { gm.current = null; latest.current.onReady?.(null); m.remove(); };
  }, [labels, cooperative, hash, only]);
  return (
    <>
      {failed && !onFail && <p className="note">The map could not load.</p>}
      <div ref={ref} className={className} role="region" aria-label="Map of river gauges" />
    </>
  );
}
