"use client";
import { useHourly, useWidth } from "@/components/gauge/hooks";
import { useNow } from "@/components/RelDay";
import { BAND_NAMES } from "@/lib/answer";
import type { Bounds } from "@/lib/windows";
import { halfWords, usualOn, type History } from "@/lib/unusual";
import { latestReading, localDateOf } from "@/lib/when";

export interface LevelContext { thr: (number | null)[]; recent: { date: string; m: number }[]; usual: History["usual"] | null }

export default function LevelScale({ id, ctx, w, at }: { id: number; ctx: LevelContext; w: Bounds | null; at: number | null }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const { files } = useHourly(id);
  const now = useNow();
  const W = width ?? 340, L = 2, R = W - 2, top = 22, bar = 26;
  const today = now === null ? null : localDateOf(now);
  const reading = files?.gauge ? latestReading(files.gauge.obs.t0, files.gauge.obs.l) : null;
  const level = reading ? reading.mm / 1000 : null;
  const usual = today ? usualOn(ctx.usual, today) : null;
  const ms = ctx.recent.map((r) => r.m);
  const range: [number, number] | null = usual ?? (ms.length ? [Math.min(...ms), Math.max(...ms)] : null);
  const thr = ctx.thr.filter((t): t is number => t !== null);
  const typed = [w?.lo, w?.hi, at].filter((v): v is number => v !== null && v !== undefined);
  const base = [level, ...(range ?? []), ...thr.slice(0, 2), ...typed].filter((v): v is number => v !== null);
  if (!base.length) return null;
  const lo0 = Math.min(...base), hi0 = Math.max(...base), pad = Math.max(0.05, (hi0 - lo0) * 0.12), a = lo0 - pad, b = hi0 + pad;
  const X = (v: number) => L + Math.min(1, Math.max(0, (v - a) / (b - a))) * (R - L);
  const edges = [a, ...thr.filter((t) => t < b), b];
  const names = thr.map((t, i) => ({ i, x: X(t), text: `${BAND_NAMES[i + 1]} ${t.toFixed(2)}` })).filter((n) => n.x < R);
  const placed: typeof names = [];
  for (const n of names.reverse()) {
    const x = Math.min(n.x, (placed.at(-1)?.x ?? R + 6) - 6 - n.text.length * 6.6);
    if (x >= L && n.x - x <= 60) placed.push({ ...n, x });
  }
  const usualText = range ? `${usual ? `Usual for ${halfWords(today!)}` : "Daily highest, last weeks"} ${range[0].toFixed(2)}–${range[1].toFixed(2)}` : "";
  const nowX = level !== null ? X(level) : 0;
  const wa = w ? X(w.lo ?? a) : 0, wb = w ? X(w.hi ?? b) : 0;
  return (
    <div className="lvscale" ref={ref} aria-hidden="true">
      <svg width={W} height={top + bar + 40} viewBox={`0 0 ${W} ${top + bar + 40}`}>
        {edges.slice(0, -1).map((e, i) => <rect key={i} className={`lvs-${i}`} x={X(e)} width={X(edges[i + 1]) - X(e)} y={top} height={bar} />)}
        {thr.filter((t) => t < b).map((t, i) => <line key={i} className={`lvs-e${i + 1}`} x1={X(t)} x2={X(t)} y1={top} y2={top + bar + 4} strokeWidth={1.5} />)}
        {range && <rect className="lvs-u" x={X(range[0])} width={Math.max(2, X(range[1]) - X(range[0]))} y={top + bar - 5} height={5} />}
        {w && wb > wa && <rect className="lvs-win" x={wa} width={wb - wa} y={top} height={bar} />}
        {typed.map((v, i) => <line key={i} className="lvs-edge" x1={X(v)} x2={X(v)} y1={top - 3} y2={top + bar + 3} />)}
        {level !== null && (
          <g>
            <path className="lvs-now" d={`M${nowX},${top}l-5,-7h10z`} />
            <text className="on" x={Math.min(Math.max(nowX, 38), W - 38)} y={11} textAnchor="middle">Latest {level.toFixed(2)}</text>
          </g>
        )}
        {placed.map((n) => <text key={n.i} className={`lvs-t${n.i + 1}`} x={n.x} y={top + bar + 16}>{n.text}</text>)}
        {range && <g><rect className="lvs-u" x={L} y={top + bar + 27} width={12} height={5} /><text x={L + 17} y={top + bar + 33}>{usualText}</text></g>}
      </svg>
    </div>
  );
}
