"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { loadHourlyGauge, loadHourlySummary } from "@/components/hourlyData";
import type { HourlyGauge, HourlySummary } from "@/lib/hourly";

export interface HourlyFiles { gauge: HourlyGauge | null; summary: HourlySummary | null }

export function useHourly(id: number, patience = 4000): { files: HourlyFiles | undefined; waited: boolean } {
  const [got, setGot] = useState<{ id: number; f: HourlyFiles } | null>(null);
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    let on = true;
    Promise.all([loadHourlyGauge(id), loadHourlySummary()]).then(([gauge, summary]) => { if (on) setGot({ id, f: { gauge, summary } }); });
    const t = setTimeout(() => { if (on) setWaited(true); }, patience);
    return () => { on = false; clearTimeout(t); };
  }, [id, patience]);
  return { files: got && got.id === id ? got.f : undefined, waited };
}

export function useHourlySummary(): HourlySummary | null | undefined {
  const [s, setS] = useState<HourlySummary | null>();
  useEffect(() => {
    let on = true;
    loadHourlySummary().then((x) => { if (on) setS(x); });
    return () => { on = false; };
  }, []);
  return s;
}

export function useWidth<E extends HTMLElement>(): [(el: E | null) => void, number | null] {
  const [w, setW] = useState<number | null>(null);
  const ro = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: E | null) => {
    ro.current?.disconnect();
    ro.current = null;
    if (!el) return;
    setW(Math.round(el.getBoundingClientRect().width));
    const o = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    o.observe(el);
    ro.current = o;
  }, []);
  return [ref, w];
}
