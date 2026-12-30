"use client";
import { useId } from "react";
import { useMine } from "@/components/useMine";
import { isWindow } from "@/lib/mine";
import { boundsText } from "@/lib/windows";

interface Geo { id: number; y0: number; y1: number; T: number; H: number; B: number; L: number; W: number; R: number }
const FADE = 22;

export default function MarksLayer({ id, y0, y1, T, H, B, L, W, R }: Geo) {
  const list = useMine().levels[String(id)];
  const uid = `mk${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  if (!list || list.length === 0) return null;
  const Y = (v: number) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const seen = (v: number | null): v is number => v !== null && v >= y0 && v <= y1;
  const bottom = H - B;
  const bands: { y: number; h: number; fade: "up" | "down" | null }[] = [];
  const edges: number[] = [];
  const rows: { text: string; ty: number }[] = [];
  const label = (note: string, else_: string) => (note ? (note.length > 18 ? `${note.slice(0, 17)}…` : note) : else_);
  for (const l of list) {
    if (!isWindow(l)) {
      if (!seen(l.m)) continue;
      edges.push(Y(l.m));
      rows.push({ text: label(l.note, `${l.m.toFixed(2)} m`), ty: Y(l.m) - 3 });
      continue;
    }
    if ((l.lo !== null && l.lo > y1) || (l.hi !== null && l.hi < y0)) continue;
    const es = [l.lo, l.hi].filter(seen).map(Y);
    edges.push(...es);
    if (l.lo !== null && l.hi !== null) {
      const a = Y(Math.min(l.hi, y1)), b = Y(Math.max(l.lo, y0));
      bands.push({ y: a, h: b - a, fade: null });
      rows.push({ text: label(l.note, boundsText(l)), ty: b - a >= 16 ? a + 12 : a - 3 });
    } else if (es.length) {
      const up = l.hi === null, y = es[0], h = Math.min(FADE, up ? y - T : bottom - y);
      bands.push({ y: up ? y - h : y, h, fade: up ? "up" : "down" });
      rows.push({ text: label(l.note, boundsText(l)), ty: up ? y - 4 : y + 12 });
    }
  }
  if (!rows.length) return null;
  rows.sort((a, b) => a.ty - b.ty);
  rows.forEach((r, i) => { r.ty = Math.max(r.ty, i ? rows[i - 1].ty + 13 : T + 11); });
  return (
    <g className="marks">
      <defs>
        <pattern id={`${uid}h`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line className="mark-h" x1={0} x2={0} y1={0} y2={6} /></pattern>
        {(["up", "down"] as const).map((d) => (
          <g key={d}>
            <linearGradient id={`${uid}g${d}`} x1={0} x2={0} y1={d === "up" ? 1 : 0} y2={d === "up" ? 0 : 1}><stop offset={0} stopColor="#fff" /><stop offset={1} stopColor="#000" /></linearGradient>
            <mask id={`${uid}m${d}`} maskContentUnits="objectBoundingBox"><rect width={1} height={1} fill={`url(#${uid}g${d})`} /></mask>
          </g>
        ))}
      </defs>
      {bands.map((b, i) => b.h > 0 && <rect key={i} x={L} width={W - R - L} y={b.y} height={b.h} fill={`url(#${uid}h)`} mask={b.fade ? `url(#${uid}m${b.fade})` : undefined} />)}
      {edges.map((y, i) => <line key={i} className="mark" x1={L} x2={W - R} y1={y} y2={y} />)}
      {rows.map((r, i) => <text key={i} className="mark-t" x={L + 4} y={r.ty}>{r.text}</text>)}
    </g>
  );
}
