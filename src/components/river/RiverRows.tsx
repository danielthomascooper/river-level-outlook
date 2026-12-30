"use client";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadHourlyGauge } from "@/components/hourlyData";
import Mark from "@/components/gauge/Mark";
import { OfficialMark } from "@/components/official";
import { useHourlySummary } from "@/components/gauge/hooks";
import { useNow } from "@/components/RelDay";
import { atText, bandAt, hourlyAge, nextHourlyAt } from "@/lib/answer";
import { controlledM } from "@/lib/controlled.mjs";
import { BAND_NAMES, bandName, type Band } from "@/lib/gaugestate";
import type { HourlyGauge } from "@/lib/hourly";
import type { RiverRowsData, RowGauge } from "@/lib/riverrows";
import { at, axisDays, dailyStrip, hourlyStrip, stripText } from "@/lib/strip";
import { dayEnd, dayLabel, latestReading, peakLabel } from "@/lib/when";

const HOUR = 3600e3;

interface Win { from: number; to: number }

const pct = (t: number, w: Win) => `${(((t - w.from) / (w.to - w.from)) * 100).toFixed(2)}%`;

const rowOf = (t: EventTarget) => { const li = (t as Element).closest?.<HTMLElement>("li[data-id]"); return li ? Number(li.dataset.id) : null; };

export default function RiverRows({ rows, loose, days, observedTo, generatedAt, compact = false, hi = null, onHover, onPick }: RiverRowsData & {
  compact?: boolean; hi?: number | null; onHover?: (id: number | null) => void; onPick?: (id: number) => void;
}) {
  const now = useNow(), sum = useHourlySummary();
  const from = now === null ? null : Math.floor(now / HOUR) * HOUR;
  const hourly = sum && now !== null && (now - Date.parse(sum.issue)) / HOUR <= 30 ? sum : null;
  const to = hourly ? Date.parse(hourly.issue) + (hourly.hours + 1) * HOUR : dayEnd(days[days.length - 1]);
  const win = useMemo(() => (from !== null && to > from ? { from, to } : null), [from, to]);
  const axis = useMemo(() => (win ? axisDays(win.from, win.to) : []), [win]);
  const [cur, setCur] = useState<{ id: number; f: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const onCur = useCallback((c: { id: number; f: number } | null) => {
    setCur(c);
    root.current?.style.setProperty("--cur", c ? `${(c.f * 100).toFixed(2)}%` : "-1px");
  }, []);
  useEffect(() => {
    if (!cur) return;
    const off = (e: PointerEvent) => { if (!(e.target as Element).closest?.(".rv-track")) onCur(null); };
    document.addEventListener("pointerdown", off);
    return () => document.removeEventListener("pointerdown", off);
  }, [cur, onCur]);
  useEffect(() => {
    const li = hi === null ? null : root.current?.querySelector(`li[data-id="${hi}"]`);
    li?.setAttribute("data-hi", "");
    return () => li?.removeAttribute("data-hi");
  }, [hi]);
  const pick = (e: React.MouseEvent) => {
    const id = (e.target as Element).closest(".rv-name") ? rowOf(e.target) : null;
    if (!onPick || id === null || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onPick(id);
  };
  const row = (g: RowGauge, last: boolean, w?: number) => (
    <Row key={g.id} g={g} days={days} win={win} axis={axis} now={now} observedTo={observedTo} cur={cur?.id === g.id ? cur.f : null} onCur={onCur} last={last} w={w} fold={compact ? 1 : 3} />
  );
  const made = hourly ? Date.parse(hourly.made) : Date.parse(generatedAt);
  const next = hourly ? Math.round(nextHourlyAt(hourly.issue) / HOUR) * HOUR : 0;

  return (
    <div className={compact ? "rv rv-c" : "rv"} ref={root} data-cur={cur ? "" : undefined} onClick={pick}
         onPointerOver={(e) => onHover?.(rowOf(e.target))} onPointerLeave={(e) => { if (e.pointerType === "mouse") onHover?.(null); }}
         onFocus={(e) => onHover?.(rowOf(e.target))} onBlur={() => onHover?.(null)}>
      <ul className="rv-key" aria-label="Key">
        {BAND_NAMES.map((n, b) => <li key={n}><i className={`rv-s rv-b${b}`} aria-hidden="true" />{n}</li>)}
        <li><i className="rv-dot" aria-hidden="true" />Highest</li>
      </ul>
      <div className="rv-axis" aria-hidden="true">
        <div className="rv-days">
          {win && axis.map((d) => (
            <span key={d.date} style={{ left: pct(d.from, win), width: `calc(${pct(d.to, win)} - ${pct(d.from, win)})` }}>
              {(d.to - d.from) / (win.to - win.from) > 0.11 ? dayLabel(d.date, null) : ""}
            </span>
          ))}
        </div>
      </div>
      {rows.length > 0 && <ol className="rv-rows">{rows.map((g, i) => row(g, i === rows.length - 1, rows.length > 1 ? 2 + Math.round((2 * i) / (rows.length - 1)) : 2))}</ol>}
      {loose.length > 0 && (
        <>
          <h2>Place on the river not known</h2>
          <ul className="rv-rows">{loose.map((g) => row(g, true))}</ul>
        </>
      )}
      <p className="rv-upd">{now === null ? " " : `Updated ${atText(made, now)}${next > now ? ` · next about ${atText(next, now)}` : ""}`}</p>
    </div>
  );
}

const Row = memo(function Row({ g, days, win, axis, now, observedTo, cur, onCur, last, w, fold }: {
  g: RowGauge; days: string[]; win: Win | null; axis: { from: number; date: string }[]; now: number | null; observedTo: string;
  cur: number | null; onCur: (c: { id: number; f: number } | null) => void; last: boolean;
  w?: number; fold: number;
}) {
  const [el, setEl] = useState<HTMLLIElement | null>(null);
  const [file, setFile] = useState<HourlyGauge | null | undefined>(undefined);
  useEffect(() => {
    if (!el) return;
    let on = true;
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      loadHourlyGauge(g.id).then((h) => { if (on) setFile(h); });
    }, { rootMargin: "400px 0px" });
    io.observe(el);
    return () => { on = false; io.disconnect(); };
  }, [el, g.id]);

  const ready = now !== null && win !== null && file !== undefined;
  const strip = useMemo(() => (ready ? hourlyStrip(file, win.from, now) ?? dailyStrip(g.d, win.from, now) : null), [ready, file, win, now, g.d]);
  const read = file && now !== null && hourlyAge(file, now).use ? latestReading(file.obs.t0, file.obs.l) : null;
  const top = controlledM(g.id), controlled = top !== null;
  const level = read
    ? { m: read.mm / 1000, b: bandAt(read.mm / 1000, file!.thr.map((v) => (v === null ? null : v / 1000)), top) as Band | null,
        note: now! - read.t > 9 * HOUR ? atText(read.t, now!) : read.trend ?? "" }
    : g.m !== null ? { m: g.m, b: g.b, note: peakLabel(observedTo).replace(/^P/, "p") } : null;
  const raised = !!strip && strip.segs.some((s) => s.b > 0);
  const text = strip && now !== null ? stripText(strip, now, controlled) : "";
  const tip = cur !== null && strip && win && now !== null ? at(win.from + cur * (win.to - win.from), strip, file ?? null, g.d, now) : null;
  const point = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onCur({ id: g.id, f: Math.min(0.9999, Math.max(0, (e.clientX - r.left) / r.width)) });
  };

  return (
    <li ref={setEl} data-id={g.id} data-ready={ready ? "" : undefined} style={w ? { "--w": `${w}px` } as React.CSSProperties : undefined}>
      {g.j && g.j.length > 0 && <Joins j={g.j} days={days} fold={fold} />}
      <div className="rv-row">
        <a className="rv-name" href={`/station/${g.id}`}><Mark id={g.id} codes={g.c} days={days} /><span>{g.n}</span><OfficialMark id={g.id} /></a>
        <div className="rv-now">
          {ready && level && (
            <>
              {level.b !== null && <span className={`lvchip c${level.b}`}>{bandName(level.b, controlled)}</span>}
              <span className="rv-m">{level.m.toFixed(2)} m</span>
              <span className="rv-tr">{level.note}</span>
            </>
          )}
          {ready && !level && <span className="rv-tr">No reading</span>}
        </div>
        <div className="rv-strip">
          <div className={`rv-track${strip?.stale ? " stale" : ""}${ready && !strip ? " none" : ""}`} aria-hidden="true"
               onPointerDown={strip ? point : undefined} onPointerMove={strip ? point : undefined}
               onPointerLeave={(e) => { if (e.pointerType === "mouse") onCur(null); }}>
            {win && axis.slice(1).map((d) => <i key={d.date} className="rv-mid" style={{ left: pct(d.from, win) }} />)}
            {win && strip?.segs.map((s) => (
              <i key={s.from} className={`rv-seg rv-b${s.b}${strip.kind === "daily" ? " day" : ""}`}
                 style={{ left: pct(s.from, win), width: `calc(${pct(Math.min(s.to, win.to), win)} - ${pct(s.from, win)})` }} />
            ))}
            {win && strip?.high && <i className="rv-dot" style={{ left: pct(strip.high.t + HOUR / 2, win) }} />}
            {ready && !strip && <span>No forecast</span>}
            {tip && <b className="rv-tip" style={{ left: `${cur! * 100}%`, transform: `translateX(-${cur! * 100}%)` }}>{tip.when} · {tip.m.toFixed(2)} m · {bandName(tip.b, controlled)}</b>}
          </div>
          {ready && (
            <p className={raised ? "rv-text" : "sr"}>
              {strip ? text : "No forecast"}
              {strip?.high && <span className="sr">. Highest {strip.high.m.toFixed(2)} m, {atText(strip.high.t, now)}</span>}
            </p>
          )}
        </div>
      </div>
      {!last && <p className="rv-gap">{g.h ? <><span aria-hidden="true">↓ </span>about {g.h} h</> : null}</p>}
    </li>
  );
});

function Joins({ j, days, fold }: { j: NonNullable<RowGauge["j"]>; days: string[]; fold: number }) {
  const list = (
    <ul className="rv-join" aria-label="Rivers joining">
      {j.map((x) => <li key={x.id}><a href={`/station/${x.id}`}><Mark id={x.id} codes={x.c} days={days} size={14} />{x.n}</a></li>)}
    </ul>
  );
  return j.length > fold ? <details className="rv-joins"><summary>{j.length} rivers join</summary>{list}</details> : list;
}
