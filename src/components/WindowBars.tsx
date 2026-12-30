"use client";
import { useEffect, useId, useRef, useState } from "react";
import "@/components/windowbars.css";
import { useWidth } from "@/components/gauge/hooks";
import { hourlyAge } from "@/lib/answer";
import type { HourlyGauge } from "@/lib/hourly";
import type { Window } from "@/lib/mine";
import { axisDays } from "@/lib/strip";
import { dayLabel } from "@/lib/when";
import { aheadText, boundsText, hoursInside, hourWords, isInside, nowText, offRange, runTexts, stepOf, STEP_NAMES, type Hour, type Step } from "@/lib/windows";

const HOUR = 3600e3;
const whole = (s: string) => s.replace(/([A-Z][a-z]{2}) (?=\d\d:)/g, "$1\u00a0");
const H = 30, TALL = [4, 11, 19, 28];
interface Axis { tA: number; tB: number; x0: number; x1: number; width: number }

export default function WindowBars({ windows, file, level, now, axis, href }: {
  windows: Window[];
  file: HourlyGauge | null;
  level: { t: number; m: number } | null;
  now: number;
  axis?: Axis | null;
  href?: string;
}) {
  const [cur, setCur] = useState<{ i: number; t: number } | null>(null);
  const [ref, w] = useWidth<HTMLDivElement>();
  const root = useRef<HTMLDivElement>(null);
  const age = hourlyAge(file, now);
  const rows = windows.map((win) => ({ win, hs: age.use ? hoursInside(file, win, now - HOUR / 2) : null }));
  const hs0 = rows.find((r) => r.hs)?.hs ?? null;
  const own = axis === undefined;
  const ahead = (win: Window, hs: Hour[]) => {
    const out = !!level && !isInside(level.m, win), next = hs.filter((h) => h.t > now);
    return aheadText(out && next.length ? next : hs, out);
  };
  const off = hs0 ? offRange(file, level) : null;
  const ax: Axis | null = !hs0 ? null : axis !== undefined ? axis
    : w ? { tA: hs0[0].t - HOUR / 2, tB: hs0[hs0.length - 1].t + HOUR / 2, x0: 0, x1: w, width: w } : null;
  const X = (t: number) => ax!.x0 + ((t - ax!.tA) / (ax!.tB - ax!.tA)) * (ax!.x1 - ax!.x0);
  const days = ax ? axisDays(Math.max(ax.tA, hs0![0].t - HOUR / 2), ax.tB) : [];

  useEffect(() => {
    if (!cur) return;
    const off = (e: PointerEvent) => { if (!(e.target as Element).closest?.(".wb-track")) setCur(null); };
    document.addEventListener("pointerdown", off);
    return () => document.removeEventListener("pointerdown", off);
  }, [cur]);

  return (
    <div className={`wb${own ? " own" : ""}${(file && !age.fresh) || off ? " stale" : ""}`} ref={own ? ref : root}>
      {ax && (
        <div className="wb-head">
          <span className="wb-h">Chance of being inside</span>
          <ul aria-label="Key">
            {STEP_NAMES.map((n, s) => <li key={n}><i aria-hidden="true"><i className={`wb-k s${s}`} style={{ height: `${(TALL[s] / H) * 100}%` }} /></i>{n}</li>)}
          </ul>
        </div>
      )}
      {own && ax && (
        <div className="wb-days" aria-hidden="true">
          {days.map((d) => X(d.to) - X(d.from) >= 36 && <span key={d.date} style={{ left: X(d.from), width: X(d.to) - X(d.from) }}>{dayLabel(d.date, now)}</span>)}
        </div>
      )}
      <ul className="wb-rows">
        {rows.map(({ win, hs }, i) => {
          const bounds = boundsText(win), name = win.note || bounds;
          const at = cur?.i === i && hs ? hs.find((h) => h.t === cur.t) ?? null : null;
          const nt = nowText(win, level, now);
          const words = [nt, hs && (off ? `level ${off} the forecast range` : ahead(win, hs))].filter(Boolean).join(" · ");
          const left = ax && hs ? Math.max(ax.x0, X(hs[0].t - HOUR / 2)) : 0;
          return (
            <li key={i} className={ax && hs ? "bar" : undefined}>
              <div className="wb-line">
                <div className="wb-name" style={!own && ax && hs ? { width: left - 10, marginRight: 10 } : undefined}>
                  {href ? <a href={href}>{name}</a> : <b>{name}</b>}
                  {win.note && <span>{bounds}</span>}
                </div>
                {ax && hs && <Track hs={hs} ax={ax} X={X} days={days} name={name} at={at} onAt={(t) => setCur(t === null ? null : { i, t })} />}
              </div>
              {(words || at) && <p className="wb-say">{at ? <b>{whole(hourWords(at))}</b> : whole(words)}</p>}
              {hs && (
                <ul className="sr" aria-label={`${name}, ${bounds}: chance of being inside`}>
                  {runTexts(hs).map((t) => <li key={t}>{t}</li>)}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Track({ hs, ax, X, days, name, at, onAt }: {
  hs: Hour[]; ax: Axis; X: (t: number) => number; days: { from: number; date: string }[]; name: string; at: Hour | null; onAt: (t: number | null) => void;
}) {
  const id = useId();
  const x0 = Math.max(ax.x0, X(hs[0].t - HOUR / 2)), W = ax.x1 - x0;
  const x = (t: number) => Math.min(W, Math.max(0, X(t) - x0));
  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const t = ax.tA + ((x0 + ((e.clientX - r.left) / r.width) * W - ax.x0) / (ax.x1 - ax.x0)) * (ax.tB - ax.tA);
    onAt(hs.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a)).t);
  };
  const i = at ? hs.indexOf(at) : 0;
  const blocks: { from: number; to: number; s: Step; rain: boolean }[] = [];
  for (const h of hs) {
    const s = stepOf(h.p), last = blocks.at(-1);
    if (last && last.s === s && last.rain === h.rain) last.to = h.t + HOUR / 2;
    else blocks.push({ from: h.t - HOUR / 2, to: h.t + HOUR / 2, s, rain: h.rain });
  }
  return (
    <div className="wb-track" style={{ width: W }} onPointerDown={pick} onPointerMove={pick}
         onPointerLeave={(e) => { if (e.pointerType === "mouse") onAt(null); }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        {days.slice(1).map((d) => <line key={d.date} className="wb-mid" x1={x(d.from)} x2={x(d.from)} y1={0} y2={H} />)}
        {blocks.map((b) => (
          <rect key={b.from} className={`s${b.s}${b.rain ? "" : " norain"}`} x={x(b.from)} width={x(b.to) - x(b.from)} y={H - TALL[b.s]} height={TALL[b.s]} />
        ))}
        <line className="wb-base" x1={0} x2={W} y1={H - 0.5} y2={H - 0.5} />
        {at && <><line className="wb-cur bg" x1={x(at.t)} x2={x(at.t)} y1={0} y2={H} /><line className="wb-cur" x1={x(at.t)} x2={x(at.t)} y1={0} y2={H} /></>}
      </svg>
      <input id={id} type="range" min={0} max={hs.length - 1} step={1} value={i} aria-label={`${name}: chance of being inside, by hour`} aria-valuetext={hourWords(hs[i])}
             onChange={(e) => onAt(hs[Number(e.currentTarget.value)].t)} onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) onAt(hs[i].t); }} onBlur={() => onAt(null)} />
    </div>
  );
}
