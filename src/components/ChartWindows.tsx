"use client";
import { domain, ML, MR, type Span, type TimelineData } from "@/components/gauge/Timeline";
import { useMine } from "@/components/useMine";
import WindowBars from "@/components/WindowBars";
import { isWindow } from "@/lib/mine";
import { hourlySeries, mergeSeries } from "@/lib/live";

export default function ChartWindows({ td, span, width }: { td: TimelineData; span: Span; width: number | null }) {
  const list = (useMine().levels[String(td.id)] ?? []).filter(isWindow);
  if (!list.length || width === null) return null;
  const last = mergeSeries(hourlySeries(td.hourly?.obs), td.live ?? []).at(-1) ?? null;
  const W = Math.max(280, width);
  return (
    <WindowBars windows={list} file={td.hourly} level={last} now={td.now} href="#my-levels"
      axis={span === "5d" ? { ...domain(td, span), x0: ML, x1: W - MR, width: W } : null} />
  );
}
