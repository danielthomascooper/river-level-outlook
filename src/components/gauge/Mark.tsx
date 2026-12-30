"use client";
import { useHourlySummary } from "@/components/gauge/hooks";
import { useNow } from "@/components/RelDay";
import { ARROW_SCALE, gaugeState, markOf, markText, rowOf, type Band, type GaugeState, type Mark as M } from "@/lib/gaugestate";

const R = [3.4, 4.9, 6.6, 7.9], R_UNKNOWN = 2.2;
const CORE = [3.4, 4.9, 3.6, 4.7], RING = [0, 0, 1.6, 2];
const AH = 0.56, AW = 0.62;

export function useGaugeState(id: number, codes: number[], days: string[]): GaugeState {
  const s = useHourlySummary(), now = useNow();
  return gaugeState(codes, days, rowOf(s, id, now), now, id);
}
export const useMark = (id: number, codes: number[], days: string[]): M => markOf(useGaugeState(id, codes, days));

// Hollow for Normal: filled, its slate is hard to tell from Raised's blue at this size.
function Arrow({ x, size, down, band }: { x: number; size: number; down: boolean; band?: Band }) {
  const cls = band === undefined ? "gm-ink" : `gm-b${band}`, hollow = band === 0;
  const s = ARROW_SCALE[band ?? 1], h = size * AH * s, w = size * AW * s, c = size / 2;
  const y0 = c - h / 2, y1 = c + h / 2, m = x + w / 2;
  const sw = size * 0.095, side = Math.hypot(w / 2, h), rin = (w * h) / (w + 2 * side), k = hollow ? 1 - sw / 2 / rin : 1;
  const cy = y1 - rin;
  const pts = [[m, y0], [x + w, y1], [x, y1]].map(([px, py]) => [m + (px - m) * k, cy + (py - cy) * k]);
  const d = `M${pts.map(([px, py]) => `${px.toFixed(2)},${(down ? size - py : py).toFixed(2)}`).join("L")}Z`;
  return <path d={d} className={hollow ? `${cls} gm-hollow` : cls} strokeWidth={hollow ? sw : undefined} />;
}

export function MarkIcon({ mark, size = 16, room = false }: { mark: M | null; size?: number; room?: boolean }) {
  const b = mark ? mark.b : 0, c = size / 2;
  const to = mark ? (mark.up ? mark.up : mark.fall) : null;
  const arrow = to !== null && to !== undefined;
  const alone = arrow && b === 0 && !!mark!.up;
  const r = ((b === null ? R_UNKNOWN : R[b]) * size) / 16;
  const aw = size * AW * (arrow ? ARROW_SCALE[to] : 1);
  const W = room ? Math.ceil(c + (R[2] * size) / 16 + size * (0.06 + AW * ARROW_SCALE[3])) : arrow && !alone ? Math.ceil(c + r + size * 0.06 + aw) : size;
  return (
    <svg className="gmark" width={W} height={size} viewBox={`0 0 ${W} ${size}`} aria-hidden="true">
      {!alone && (b === null || b < 2
        ? <circle cx={c} cy={c} r={r} className={b === null ? "gm-unk" : `gm-b${b}`} />
        : <g className={`gm-b${b}`}>
            <circle cx={c} cy={c} r={((R[b] - RING[b] / 2) * size) / 16} className="gm-ring" strokeWidth={(RING[b] * size) / 16} />
            <circle cx={c} cy={c} r={(CORE[b] * size) / 16} />
          </g>)}
      {arrow && <Arrow x={alone ? c - aw / 2 : c + r + size * 0.06} size={size} down={!mark!.up} band={to} />}
    </svg>
  );
}

export function ArrowIcon({ size = 16, down = false, band }: { size?: number; down?: boolean; band?: Band }) {
  const W = Math.ceil(size * AW * ARROW_SCALE[band ?? 1]);
  return (
    <svg className="gmark" width={W} height={size} viewBox={`0 0 ${W} ${size}`} aria-hidden="true">
      <Arrow x={0} size={size} down={down} band={band} />
    </svg>
  );
}

export default function Mark({ id, codes, days, size }: { id: number; codes: number[]; days: string[]; size?: number }) {
  const mark = useMark(id, codes, days);
  return <><MarkIcon mark={mark} size={size} /><span className="sr"> ({markText(mark)})</span></>;
}
