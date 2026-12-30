"use client";
import { useState } from "react";
import "./timeline.css";
import MarksLayer from "@/components/MarksLayer";
import { fmtDay } from "@/lib/format";
import { BAND_NAMES, type High, type Peak } from "@/lib/answer";
import { CONTROLLED_TO } from "@/lib/controlled.mjs";
import { chartText } from "@/lib/charttext";
import type { Fresh } from "@/lib/fresh";
import type { HourlyGauge } from "@/lib/hourly";
import type { LeadForecast } from "@/lib/types";
import { dayEnd, localDateOf, localTime } from "@/lib/when";

const HOUR = 3600e3, DAY = 86400e3, GAP_H = 12;
export const ML = 54, MR = 8;
export type Span = "5d" | "2w" | "2m";
export const SPANS: { k: Span; label: string; days: number }[] = [
  { k: "5d", label: "5 days", days: 5 }, { k: "2w", label: "2 weeks", days: 14 }, { k: "2m", label: "2 months", days: 60 },
];
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export interface TimelineData {
  id: number;
  now: number;
  thr: (number | null)[];
  top?: number | null;
  hourly: HourlyGauge | null;
  live?: { t: number; m: number }[] | null;
  fresh?: Fresh | null;
  stale: boolean;
  daily: { date: string; m: number }[];
  leads: LeadForecast[];
  heldSince: string | null;
  peak: Peak | null;
  high?: High | null;
}

const mid = (date: string) => Date.parse(`${date}T21:00:00Z`);
const localMidnight = (d: string) => { const t = Date.parse(`${d}T00:00:00Z`); return localTime(t) === "01:00" ? t - HOUR : t; };
const shiftD = (d: string, k: number) => new Date(Date.parse(`${d}T12:00:00Z`) + k * DAY).toISOString().slice(0, 10);

export function domain(d: TimelineData, span: Span) {
  const fc = d.hourly?.fc;
  const lastLead = d.leads.length ? d.leads[d.leads.length - 1].date : null;
  const tB = fc ? Date.parse(fc.t0) + (fc.m.length - 1) * HOUR : lastLead ? dayEnd(lastLead) : d.now + 2 * HOUR;
  return { tA: tB - SPANS.find((s) => s.k === span)!.days * DAY, tB };
}

export function hasContent(d: TimelineData, span: Span): boolean {
  const { tA, tB } = domain(d, span);
  if (d.hourly?.fc || d.leads.length) return true;
  const t0 = d.hourly ? Date.parse(d.hourly.obs.t0) : 0;
  const n = d.hourly ? d.hourly.obs.l.filter((v, i) => v !== null && t0 + i * HOUR >= tA).length : 0;
  return n + d.daily.filter((o) => mid(o.date) >= tA && mid(o.date) <= tB && (!n || mid(o.date) < t0)).length > 1;
}

interface Box { x0: number; y0: number; x1: number; y1: number }
const hit = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

export default function Timeline({ d, span, width, labelledBy }: { d: TimelineData; span: Span; width: number; labelledBy: string }) {
  const [tip, setTip] = useState<number | null>(null);
  const W = Math.max(280, width);
  const H = Math.round(Math.min(540, Math.max(240, W * 0.6)));      // keep in step with .tl-room in timeline.css
  const FS = W < 500 ? 11.5 : 12;
  const ml = ML, mr = MR, mt = 18, mb = 40;
  const pw = W - ml - mr, ph = H - mt - mb;
  const { tA, tB } = domain(d, span);
  const X = (t: number) => ml + ((t - tA) / (tB - tA)) * pw;

  const h = d.hourly, fc = h?.fc;
  const obsT0 = h ? Date.parse(h.obs.t0) : Infinity;
  const obs = h ? h.obs.l.map((v, i) => ({ t: obsT0 + i * HOUR, m: v === null ? null : v / 1000 })).filter((o) => o.t >= tA) : [];
  const live = h && d.live ? d.live.filter((o) => o.t >= tA && o.t <= tB) : [];
  const hasObs = obs.some((o) => o.m !== null);
  const dailyPts = d.daily.map((o) => ({ t: mid(o.date), m: o.m, date: o.date }))
    .filter((o) => o.t >= tA && o.t <= tB && (!hasObs || o.t < obsT0)).sort((a, b) => a.t - b.t);
  const tIssue = h ? Date.parse(h.issue) : null;
  const base = h ? (h.now !== null ? h.now / 1000 : [...obs].reverse().find((o) => o.m !== null)?.m ?? null) : null;
  const fcT0 = fc ? Date.parse(fc.t0) : 0;
  const moved = fc && d.fresh ? d.fresh : null;
  const F = moved ? moved.pts.map((p) => ({ t: p.t, m: p.m / 1000, lo50: p.lo50 / 1000, hi50: p.hi50 / 1000, lo90: p.lo90 / 1000, hi90: p.hi90 / 1000 }))
    : fc ? fc.m.map((_, i) => ({ t: fcT0 + i * HOUR, m: fc.m[i] / 1000, lo50: fc.lo50[i] / 1000, hi50: fc.hi50[i] / 1000, lo90: fc.lo90[i] / 1000, hi90: fc.hi90[i] / 1000 })) : [];
  const F0 = F.length ? F[0].t : 0;
  const bars = !fc ? d.leads.filter((l) => l.quantiles_m.q50 !== null).map((l) => ({ t: mid(l.date), date: l.date, m: l.quantiles_m.q50 as number, lo: l.quantiles_m.q05 ?? (l.quantiles_m.q50 as number), hi: l.quantiles_m.q95 ?? (l.quantiles_m.q50 as number) })) : [];

  const vals: number[] = [...obs.flatMap((o) => (o.m === null ? [] : [o.m])), ...live.map((o) => o.m), ...dailyPts.map((o) => o.m), ...F.flatMap((p) => [p.lo90, p.hi90]), ...bars.flatMap((b) => [b.lo, b.hi])];
  if (base !== null && fc) vals.push(base);
  const high = fc && d.high ? d.high : null;
  if (high) vals.push(high.m);
  if (!vals.length) return null;
  const lo = Math.min(...vals), hi = Math.max(...vals), s0 = Math.max(hi - lo, 0.05);
  let top = hi;
  const shown = [false, false, false];
  const t1 = d.thr[0];
  if (t1 !== null && t1 !== undefined && t1 <= hi + 3 * s0) { shown[0] = true; top = Math.max(top, t1); }
  const cap = d.top ?? null, capOn = cap !== null && cap <= hi + 3 * s0;
  if (capOn) top = Math.max(top, cap);
  for (let k = 1; k < 3; k++) {
    const t = d.thr[k];
    if (shown[k - 1] && t !== null && t !== undefined && t <= top + 0.3 * (top - lo)) { shown[k] = true; top = Math.max(top, t); }
  }
  const pad = (top - lo) * 0.07 || 0.05;
  const y0 = lo - pad;
  let y1 = top + pad;
  const tTop = capOn ? cap : [2, 1, 0].map((k) => (shown[k] ? d.thr[k] : null)).find((t) => t !== null && t !== undefined);
  if (tTop !== undefined && tTop !== null) {
    const f = 1 - (FS + 10) / ph;
    if ((tTop - y0) / (y1 - y0) > f) y1 = y0 + (tTop - y0) / f;
  }
  const Y = (v: number) => mt + (1 - (v - y0) / (y1 - y0)) * ph;
  const xy = (t: number, v: number) => `${X(t).toFixed(1)},${Y(v).toFixed(1)}`;

  const steps = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10];
  const want = Math.max(3, Math.floor(ph / 40));
  const step = steps.find((s) => (y1 - y0) / s <= want) ?? 10;
  const ticks: number[] = [];
  for (let v = Math.ceil(y0 / step) * step; v <= y1 - (y1 - y0) * 0.02; v += step) ticks.push(+v.toFixed(4));

  const today = localDateOf(d.now);
  const mids: { t: number; date: string }[] = [];
  for (let dd = shiftD(localDateOf(tA), -1); ; dd = shiftD(dd, 1)) {
    const t = localMidnight(dd);
    if (t > tB) break;
    mids.push({ t, date: dd });
  }
  const pxDay = pw / ((tB - tA) / DAY);
  const dayText = (date: string) => (date === today ? "Today" : WD[new Date(`${date}T12:00:00Z`).getUTCDay()]);
  const dateText = (date: string) => (date === today ? "Today" : `${Number(date.slice(8))} ${MON[Number(date.slice(5, 7)) - 1]}`);
  const xLabels: { x: number; text: string; strong: boolean }[] = [];
  const grid: number[] = [];
  const hourLines: number[] = [], hourTicks: number[] = [], hourLabels: { x: number; text: string }[] = [];
  if (span === "5d") {
    for (const m of mids) {
      for (let h = 1; h < 24; h++) {
        const t = m.t + h * HOUR;
        if (t <= tA || t >= tB) continue;
        if (h % 6 === 0) hourLines.push(t);
        else if (pxDay >= 96) hourTicks.push(t);
        if (h === 12 && pxDay >= 84) hourLabels.push({ x: X(t), text: "12:00" });
      }
    }
  }
  if (span === "5d") {
    for (let i = 0; i < mids.length; i++) {
      const a = Math.max(mids[i].t, tA), b = Math.min(i + 1 < mids.length ? mids[i + 1].t : tB, tB);
      if (mids[i].t > tA && mids[i].t < tB) grid.push(mids[i].t);
      if (X(b) - X(a) >= 34) xLabels.push({ x: (X(a) + X(b)) / 2, text: dayText(mids[i].date), strong: mids[i].date >= today });
    }
  } else {
    const every = [1, 2, 3, 4, 7, 14, 21].find((k) => k * pxDay >= 48) ?? 28;
    const ti = mids.findIndex((m) => m.date === today);
    mids.forEach((m, i) => {
      if (m.t <= tA || m.t >= tB) return;
      const on = ti >= 0 ? (i - ti) % every === 0 : i % every === 0;
      if (pxDay >= 9 || on) grid.push(m.t);
      const c = m.t + DAY / 2;
      if (on && c < tB) xLabels.push({ x: X(c), text: dateText(m.date), strong: m.date >= today });
    });
  }

  const placed: Box[] = [];
  const plot: Box = { x0: ml, y0: mt, x1: W - mr, y1: mt + ph };
  const textBox = (x: number, y: number, text: string, anchor: "start" | "end" | "middle", fs = FS): Box => {
    const w = text.length * fs * 0.56;
    const x0 = anchor === "start" ? x : anchor === "end" ? x - w : x - w / 2;
    return { x0: x0 - 2, y0: y - fs, x1: x0 + w + 2, y1: y + 3 };
  };
  const inside = (b: Box) => b.x0 >= plot.x0 - 1 && b.x1 <= plot.x1 + 1 && b.y0 >= plot.y0 - 1 && b.y1 <= plot.y1 + 1;
  const tryPlace = (cands: { x: number; y: number; anchor: "start" | "end" | "middle" }[], text: string, fs = FS) => {
    for (const c of cands) {
      const b = textBox(c.x, c.y, text, c.anchor, fs);
      if (inside(b) && placed.every((p) => !hit(p, b))) { placed.push(b); return c; }
    }
    return null;
  };

  const zones: { k: number; yTop: number; yBot: number; line: number | null }[] = [];
  const bandLabels: { k: number; y: number; text: string }[] = [];
  for (let k = 0; k < 3; k++) {
    const t = d.thr[k];
    if (!shown[k] || t === null || t === undefined || t >= y1) continue;
    const next = k < 2 && shown[k + 1] ? (d.thr[k + 1] as number) : y1;
    const yTop = Y(Math.min(next, y1)), yBot = Y(Math.max(t, y0));
    zones.push({ k, yTop, yBot, line: t >= y0 ? Y(t) : null });
    bandLabels.push({ k, y: Math.min(yBot - 4, mt + ph - 4), text: `${BAND_NAMES[k + 1]} ${t.toFixed(2)}` });
  }
  if (capOn && cap < y1) {
    zones.push({ k: 2, yTop: mt, yBot: Y(Math.max(cap, y0)), line: cap >= y0 ? Y(cap) : null });
    bandLabels.push({ k: 2, y: Math.min(Y(Math.max(cap, y0)) - 4, mt + ph - 4), text: `${CONTROLLED_TO} ${cap.toFixed(2)}` });
  }
  bandLabels.sort((a, b) => b.y - a.y);
  for (let i = 1; i < bandLabels.length; i++) bandLabels[i].y = Math.min(bandLabels[i].y, bandLabels[i - 1].y - (FS + 3));
  if (bandLabels.length && bandLabels[bandLabels.length - 1].y < mt + FS + 1) {
    bandLabels[bandLabels.length - 1].y = mt + FS + 1;
    for (let i = bandLabels.length - 2; i >= 0; i--) bandLabels[i].y = Math.max(bandLabels[i].y, bandLabels[i + 1].y + FS + 3);
  }
  for (const b of bandLabels) placed.push(textBox(W - mr - 4, b.y, b.text, "end"));
  const raisedAbove = !shown[0] && t1 !== null && t1 !== undefined, capAbove = cap !== null && !capOn;
  const aboveText = capAbove ? `${CONTROLLED_TO} ${cap.toFixed(2)} ↑` : raisedAbove ? `${BAND_NAMES[1]} ${t1!.toFixed(2)} ↑` : "";
  if (aboveText) placed.push(textBox(W - mr - 4, mt + FS + 1, aboveText, "end"));

  type FP = (typeof F)[number];
  const from = moved ?? (base !== null && tIssue !== null ? { t: tIssue, m: base } : null);
  const start: FP[] = from ? [{ t: from.t, m: from.m, lo50: from.m, hi50: from.m, lo90: from.m, hi90: from.m }] : [];
  const rainN = fc ? Math.max(1, Math.min(Math.round((fcT0 - F0) / HOUR) + fc.rain_h, F.length)) : 0;
  const pieces: FP[][] = fc ? [[...start, ...F.slice(0, rainN)], ...(rainN < F.length ? [F.slice(rainN - 1)] : [])] : [];
  const area = (ps: FP[], a: "lo50" | "lo90", b: "hi50" | "hi90") =>
    `M${ps.map((p) => xy(p.t, p[b])).join("L")}L${ps.slice().reverse().map((p) => xy(p.t, p[a])).join("L")}Z`;
  const mline = (ps: FP[]) => `M${ps.map((p) => xy(p.t, p.m)).join("L")}`;

  let obsPath = "", gapPath = "";
  let pen = false, last: { t: number; m: number } | null = null;
  for (const o of [...obs, ...live]) {
    if (o.m === null) { pen = false; continue; }
    if (!pen && last && o.t - last.t <= GAP_H * HOUR) gapPath += `M${xy(last.t, last.m)}L${xy(o.t, o.m)}`;
    obsPath += `${pen ? "L" : "M"}${xy(o.t, o.m)}`;
    pen = true; last = { t: o.t, m: o.m };
  }
  const dailyPath = dailyPts.map((p, i) => `${i ? "L" : "M"}${xy(p.t, p.m)}`).join("");

  const nowX = d.now >= tA && d.now <= tB ? X(d.now) : null;
  const nowBox: Box | null = nowX !== null ? { x0: nowX - 2, y0: mt, x1: nowX + 2, y1: mt + ph } : null;
  if (nowBox) placed.push(nowBox);

  const notes: { x: number; y: number; text: string; anchor: "start" | "end" | "middle"; cls: string }[] = [];
  let peakDot: { x: number; y: number } | null = null;
  let highLine: { x0: number; x1: number; y: number; text: string } | null = null;
  if (high) {
    const y = Y(high.m);
    highLine = { x0: ml, x1: W - mr, y, text: high.m.toFixed(2) };
  }
  if (fc && d.peak && !d.peak.day && !d.peak.past && d.peak.t !== null && d.peak.t >= tA && d.peak.t <= tB) {
    const i = Math.round((d.peak.t - F0) / HOUR);
    if (F[i]) {
      peakDot = { x: X(F[i].t), y: Y(F[i].m) };
      placed.push({ x0: peakDot.x - 5, y0: peakDot.y - 5, x1: peakDot.x + 5, y1: peakDot.y + 5 });
    }
  }
  if (dailyPts.length > 1 && span !== "5d") {
    const p = dailyPts[0];
    const c = tryPlace([{ x: X(p.t) + 2, y: Y(p.m) - 8, anchor: "start" }, { x: X(p.t) + 2, y: Y(p.m) + FS + 6, anchor: "start" }], "daily highest");
    if (c) notes.push({ ...c, text: "daily highest", cls: "tl-note" });
  }

  const fault = d.heldSince ? Math.max(Date.parse(`${d.heldSince}T00:00:00Z`), tA) : null;

  let tipBox: { x: number; y: number | null; lines: string[] } | null = null;
  if (tip !== null) {
    const when = (t: number) => `${WD[new Date(`${localDateOf(t)}T12:00:00Z`).getUTCDay()]} ${localTime(t)}`;
    const fi = fc ? Math.round((tip - F0) / HOUR) : -1;
    const oi = h ? Math.round((tip - obsT0) / HOUR) : -1;
    if (fc && F[fi] && (moved ? tip >= (moved.t + F0) / 2 : tip >= F0 - HOUR / 2)) {
      const p = F[fi];
      const r = live.find((o) => Math.abs(o.t - p.t) <= HOUR / 8);
      tipBox = { x: X(p.t), y: Y(p.m), lines: [when(p.t), ...(r ? [`Level ${r.m.toFixed(2)} m`] : []), `Most likely ${p.m.toFixed(2)} m`, `1 in 2: ${p.lo50.toFixed(2)}–${p.hi50.toFixed(2)} m`, `9 in 10: ${p.lo90.toFixed(2)}–${p.hi90.toFixed(2)} m`] };
    } else if (live.length && tip > obsT0 + (h!.obs.l.length - 1) * HOUR) {
      const p = live.reduce((a, b) => (Math.abs(b.t - tip) < Math.abs(a.t - tip) ? b : a));
      tipBox = { x: X(p.t), y: Y(p.m), lines: [when(p.t), `Level ${p.m.toFixed(2)} m`] };
    } else if (h && oi >= 0 && oi < h.obs.l.length && obsT0 + oi * HOUR >= tA) {
      const v = h.obs.l[oi];
      tipBox = { x: X(obsT0 + oi * HOUR), y: v === null ? null : Y(v / 1000), lines: [when(obsT0 + oi * HOUR), v === null ? "No reading" : `Level ${(v / 1000).toFixed(2)} m`] };
    } else {
      const near = [...dailyPts.map((p) => ({ ...p, bar: null as null | (typeof bars)[number] })), ...bars.map((b) => ({ t: b.t, m: b.m, date: b.date, bar: b }))]
        .sort((a, b) => Math.abs(a.t - tip) - Math.abs(b.t - tip))[0];
      if (near && Math.abs(near.t - tip) <= 0.75 * DAY) {
        tipBox = { x: X(near.t), y: Y(near.m), lines: near.bar
          ? [fmtDay(near.date), `Most likely highest ${near.m.toFixed(2)} m`, `9 in 10: ${near.bar.lo.toFixed(2)}–${near.bar.hi.toFixed(2)} m`]
          : [fmtDay(near.date), `Highest ${near.m.toFixed(2)} m`] };
      }
    }
  }
  const tipW = tipBox ? Math.max(...tipBox.lines.map((s) => s.length)) * FS * 0.58 + 14 : 0;
  const tipH = tipBox ? tipBox.lines.length * (FS + 4) + 8 : 0;
  const tipX = tipBox ? (tipBox.x + 10 + tipW <= W - mr ? tipBox.x + 10 : Math.max(ml, tipBox.x - 10 - tipW)) : 0;
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    setTip(x < ml - 8 || x > W - mr + 8 ? null : tA + ((x - ml) / pw) * (tB - tA));
  };

  return (
    <svg className="tl" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={chartText(d, tA)} aria-describedby={labelledBy} style={{ fontSize: FS }}
         onPointerDown={pick} onPointerMove={pick} onPointerLeave={(e) => { if (e.pointerType === "mouse") setTip(null); }} onPointerCancel={() => setTip(null)}>
      {zones.map((z) => <rect key={z.k} x={ml} y={z.yTop} width={pw} height={Math.max(0, z.yBot - z.yTop)} className={`tl-z${z.k + 1}`} />)}
      {ticks.map((v) => (
        <g key={v}>
          <line className="tl-grid" x1={ml} x2={W - mr} y1={Y(v)} y2={Y(v)} />
          {!(highLine && Math.abs(Y(v) - highLine.y) < FS + 1) &&
            <text x={ml - 6} y={Y(v) + FS / 3} textAnchor="end" className="tl-tick">{v.toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0)}</text>}
        </g>
      ))}
      {hourLines.map((t) => <line key={t} className="tl-grid tl-grid-h" x1={X(t)} x2={X(t)} y1={mt} y2={mt + ph} />)}
      {grid.map((t) => <line key={t} className={span === "5d" ? "tl-grid tl-grid-d" : "tl-grid"} x1={X(t)} x2={X(t)} y1={mt} y2={mt + ph + (span === "5d" ? 18 : 0)} />)}
      {hourTicks.map((t) => <line key={t} className="tl-axis" x1={X(t)} x2={X(t)} y1={mt + ph} y2={mt + ph + 3} />)}
      {hourLines.map((t) => <line key={`k${t}`} className="tl-axis" x1={X(t)} x2={X(t)} y1={mt + ph} y2={mt + ph + 6} />)}
      <line className="tl-axis" x1={ml} x2={ml} y1={mt} y2={mt + ph} />
      <line className="tl-axis" x1={ml} x2={W - mr} y1={mt + ph} y2={mt + ph} />
      <text className="tl-ytitle" transform={`translate(13 ${mt + ph / 2}) rotate(-90)`} textAnchor="middle">Level (m)</text>
      {hourLabels.map((l) => <text key={`h${l.x}`} x={l.x} y={mt + ph + 17} textAnchor="middle" className="tl-hour">{l.text}</text>)}
      {xLabels.map((l) => <text key={l.x} x={l.x} y={H - 6} textAnchor="middle" className={l.strong ? "tl-day on" : "tl-day"}>{l.text}</text>)}
      {zones.map((z) => z.line !== null && <line key={z.k} className={`tl-l${z.k + 1}`} x1={ml} x2={W - mr} y1={z.line} y2={z.line} />)}
      {fault !== null && fault < Math.min(d.now, tB) && (
        <g className="tl-fault">
          <rect x={X(fault)} y={mt} width={X(Math.min(d.now, tB)) - X(fault)} height={ph} />
          <text x={(X(fault) + X(Math.min(d.now, tB))) / 2} y={mt + FS + 4} textAnchor="middle">Gauge fault</text>
        </g>
      )}
      <MarksLayer id={d.id} y0={y0} y1={y1} T={mt} H={H} B={mb} L={ml} W={W} R={mr} />
      {pieces.map((ps, i) => (
        <g key={i} className={`tl-fc${i ? " tl-norain" : ""}${d.stale ? " tl-stale" : ""}`}>
          <path className="tl-b90" d={area(ps, "lo90", "hi90")} />
          <path className="tl-b50" d={area(ps, "lo50", "hi50")} />
          <path className="tl-med" d={mline(ps)} />
        </g>
      ))}
      {bars.map((b) => (
        <g key={b.date} className="tl-bar">
          <line x1={X(b.t)} x2={X(b.t)} y1={Y(b.hi)} y2={Y(b.lo)} />
          <circle cx={X(b.t)} cy={Y(b.m)} r={4} />
        </g>
      ))}
      {dailyPath && <path className="tl-daily" d={dailyPath} />}
      {dailyPts.map((p) => <circle key={p.t} className="tl-dailyd" cx={X(p.t)} cy={Y(p.m)} r={2.4} />)}
      {gapPath && <path className="tl-gap" d={gapPath} />}
      {obsPath && <path className="tl-obs" d={obsPath} />}
      {live.length > 0 ? <circle className="tl-end" cx={X(live[live.length - 1].t)} cy={Y(live[live.length - 1].m)} r={4.5} />
        : fc && tIssue !== null && base !== null && <circle className="tl-end" cx={X(tIssue)} cy={Y(base)} r={4.5} />}
      {highLine && <path className="tl-hi" d={`M${highLine.x0},${highLine.y}H${highLine.x1}`} />}
      {highLine && <text x={ml - 6} y={highLine.y + FS / 3} textAnchor="end" className="tl-tick tl-hn">{highLine.text}</text>}
      {peakDot && <circle className="tl-pk" cx={peakDot.x} cy={peakDot.y} r={4} />}
      {nowX !== null && (
        <g className="tl-now">
          <line x1={nowX} x2={nowX} y1={mt - 2} y2={mt + ph} />
          <text x={Math.min(Math.max(nowX, ml + 12), W - mr - 12)} y={mt - 5} textAnchor="middle">Now</text>
        </g>
      )}
      {bandLabels.map((b) => <text key={b.k} x={W - mr - 4} y={b.y} textAnchor="end" className={`tl-bt tl-t${b.k + 1}`}>{b.text}</text>)}
      {aboveText && <text x={W - mr - 4} y={mt + FS + 1} textAnchor="end" className={capAbove ? "tl-bt tl-t3" : "tl-bt tl-t1"}>{aboveText}</text>}
      {notes.map((n) => <text key={n.text} x={n.x} y={n.y} textAnchor={n.anchor} className={n.cls}>{n.text}</text>)}
      {tipBox && (
        <g className="tl-tip" aria-hidden="true">
          <line x1={tipBox.x} x2={tipBox.x} y1={mt} y2={mt + ph} />
          {tipBox.y !== null && <circle cx={tipBox.x} cy={tipBox.y} r={4} />}
          <rect x={tipX} y={mt + 2} width={tipW} height={tipH} rx={5} />
          {tipBox.lines.map((s, i) => <text key={i} x={tipX + 7} y={mt + 2 + (i + 1) * (FS + 4)} className={i ? undefined : "on"}>{s}</text>)}
        </g>
      )}
    </svg>
  );
}
