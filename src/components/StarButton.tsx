"use client";
import { toggleGauge } from "@/lib/mine";
import { useMine } from "@/components/useMine";

export default function StarButton({ id, title, compact = false }: { id: number; title?: string; compact?: boolean }) {
  const saved = useMine().gauges.includes(id);
  const text = saved ? "Saved to My gauges" : "Save to My gauges";
  if (compact) {
    return (
      <button type="button" className={`starbtn compact${saved ? " on" : ""}`} aria-pressed={saved}
              aria-label={`${text}${title ? `: ${title}` : ""}`} title={text} onClick={() => toggleGauge(id)}>
        <span aria-hidden="true">{saved ? "★" : "☆"}</span>
      </button>
    );
  }
  return (
    <button type="button" className={`starbtn${saved ? " on" : ""}`} aria-pressed={saved} onClick={() => toggleGauge(id)}>
      <span aria-hidden="true">{saved ? "★" : "☆"}</span> {text}
    </button>
  );
}
