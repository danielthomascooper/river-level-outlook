"use client";
import { useId, useMemo, useRef, useState } from "react";
import { stationTitle } from "@/lib/format";
import type { MapData, MapGauge } from "@/lib/mapview";
import { riverKey, type RiverEntry } from "@/lib/riverpages";
import { fit, norm, outcode, words } from "@/lib/search";
import { loadGeo, loadMapData, loadRiverEntries, type Geo } from "./mapData";

export type Choice =
  | { k: "river"; r: RiverEntry }
  | { k: "place"; name: string; at: [number, number] }
  | { k: "gauge"; g: MapGauge }
  | { k: "all"; q: string };

interface Opt { key: string; label: string; sub?: string; c: Choice }
interface Found { rivers: Opt[]; places: Opt[]; gauges: Opt[] }

const STOP = new Set(["at", "river", "the", "afon", "near"]);
export function queryWords(text: string): string[] {
  const all = words(text), kept = all.filter((w) => !STOP.has(w));
  return kept.length ? kept : all;
}

export function matchGauges(gauges: MapGauge[], text: string): MapGauge[] {
  const q = queryWords(text), id = norm(text);
  if (!q.length) return [];
  return gauges.map((g) => ({ g, f: String(g.id) === id ? 4 : Math.max(fit(`${g.n ?? ""} ${g.r ?? ""}`, q), fit(`${g.r ?? ""} ${g.n ?? ""}`, q)) }))
    .filter((x) => x.f > 0)
    .sort((a, b) => b.f - a.f || b.g.w - a.g.w || stationTitle({ river: a.g.r, name: a.g.n, id: a.g.id }).localeCompare(stationTitle({ river: b.g.r, name: b.g.n, id: b.g.id })))
    .map((x) => x.g);
}

const RIVERS = 6, PLACES = 5, GAUGES = 8;

function find(text: string, index: RiverEntry[] | null, geo: Geo | null, data: MapData | null, maxGauges = GAUGES): Found & { allGauges: number } {
  const q = queryWords(text);
  const out: Found & { allGauges: number } = { rivers: [], places: [], gauges: [], allGauges: 0 };
  if (!q.length || norm(text).length < 2) return out;
  if (index) {
    out.rivers = index.map((r) => ({ r, f: Math.max(fit(r.name, q) * 2, fit(r.label, q)) }))
      .filter((x) => x.f > 0)
      .sort((a, b) => b.f - a.f || b.r.g.length - a.r.g.length || a.r.label.localeCompare(b.r.label))
      .slice(0, RIVERS)
      .map(({ r }) => ({ key: `r:${riverKey(r)}`, label: r.label, sub: `${r.g.length} ${r.g.length === 1 ? "gauge" : "gauges"}`, c: { k: "river", r } }));
  }
  if (geo) {
    const oc = outcode(text), at = oc ? geo.out[oc] : undefined;
    if (oc && at) out.places.push({ key: `pc:${oc}`, label: oc, c: { k: "place", name: oc, at: [at[1], at[0]] } });
    const seen = new Set<string>();
    const hits: { p: Geo["places"][number]; f: number; rank: number }[] = [];
    geo.places.forEach((p, rank) => { const f = fit(p[0], q); if (f) hits.push({ p, f, rank }); });
    for (const { p } of hits.sort((a, b) => b.f - a.f || a.rank - b.rank)) {
      if (out.places.length >= PLACES) break;
      if (seen.has(p[0])) continue;
      seen.add(p[0]);
      out.places.push({ key: `p:${p[0]}:${p[1]}`, label: p[0], c: { k: "place", name: p[0], at: [p[2], p[1]] } });
    }
  }
  if (data) {
    const all = matchGauges(data.gauges, text);
    out.allGauges = all.length;
    out.gauges = all.slice(0, maxGauges).map((g) => ({ key: `g:${g.id}`, label: stationTitle({ river: g.r, name: g.n, id: g.id }), c: { k: "gauge", g } }));
    if (all.length > maxGauges) out.gauges.push({ key: "all", label: `All ${all.length} gauges`, c: { k: "all", q: text.trim() } });
  }
  return out;
}

export default function MapSearch({ data, label, onChoose, onClear, inline = false }: {
  data: MapData | null;
  label: string;
  onChoose: (c: Choice) => void;
  onClear: () => void;
  inline?: boolean;
}) {
  const [text, setText] = useState(label);
  const [shown, setShown] = useState(label);
  if (label !== shown) { setShown(label); setText(label); }
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [index, setIndex] = useState<RiverEntry[] | null>(null);
  const [geo, setGeo] = useState<Geo | null>(null);
  const [gauges, setGauges] = useState<MapData | null>(null);
  const [here, setHere] = useState<"asking" | "failed" | null>(null);
  const [every, setEvery] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();

  const load = () => {
    if (!index) loadRiverEntries().then(setIndex).catch(() => {});
    if (!geo) loadGeo().then(setGeo).catch(() => {});
    if (!data && !gauges) loadMapData().then(setGauges).catch(() => {});
  };
  const found = useMemo(() => find(text, index, geo, data ?? gauges, every ? Infinity : GAUGES), [text, index, geo, data, gauges, every]);
  const groups: [string, Opt[]][] = [["Rivers", found.rivers], ["Places", found.places], ["Gauges", found.gauges]];
  const opts = groups.flatMap(([, o]) => o);
  const loading = !index || !geo || !(data ?? gauges);
  const listOpen = open && norm(text).length >= 2;

  const choose = (o: Opt, byPointer = false) => {
    if (inline && o.c.k === "all") { setEvery(true); return; }
    setText(o.c.k === "all" ? o.c.q : o.label);
    setOpen(false); setActive(-1);
    if (byPointer) (document.activeElement as HTMLElement | null)?.blur();
    onChoose(o.c);
  };
  const clear = () => { setText(""); setOpen(false); setHere(null); onClear(); input.current?.focus(); };
  const locate = () => {
    setOpen(false); setHere("asking");
    if (!navigator.geolocation) { setHere("failed"); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => { setHere(null); setText(""); onChoose({ k: "place", name: "you", at: [p.coords.longitude, p.coords.latitude] }); },
      () => setHere("failed"), { maximumAge: 600000, timeout: 15000 });
  };
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!opts.length) return;
      setOpen(true);
      setActive((a) => (e.key === "ArrowDown" ? (a + 1) % opts.length : (a <= 0 ? opts.length : a) - 1));
    } else if (e.key === "Enter") {
      const o = opts[active] ?? opts[0];
      if (listOpen && o) { e.preventDefault(); choose(o); }
    } else if (e.key === "Escape") {
      if (listOpen) { e.preventDefault(); setOpen(false); setActive(-1); }
    }
  };

  const first = groups.map((_, k) => groups.slice(0, k).reduce((m, [, o]) => m + o.length, 0));
  return (
    <div className="msearch" role="search">
      <div className="mfield">
        <label htmlFor={id} className="sr">Town, river or postcode</label>
        <input id={id} ref={input} type="text" inputMode="search" enterKeyHint="search" placeholder="Town, river or postcode" autoComplete="off"
               role="combobox" aria-expanded={listOpen} aria-controls={`${id}-list`} aria-autocomplete="list"
               aria-activedescendant={listOpen && active >= 0 ? `${id}-o${active}` : undefined}
               value={text} onFocus={(e) => { load(); setOpen(true); if (text && text === label) e.target.select(); }} onBlur={() => setOpen(false)} onKeyDown={onKey}
               onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1); setHere(null); setEvery(false); load(); }} />
        {text && <button type="button" className="mclear" aria-label="Clear" onClick={clear}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        </button>}
        <button type="button" className="mlocate" aria-label="Use my location" title="Use my location" onClick={locate}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="9" cy="9" r="4" /><path d="M9 1v3M9 14v3M1 9h3M14 9h3" /></svg>
        </button>
      </div>
      {here && <p className="mmsg" role="status">{here === "asking" ? "Finding your location…" : "Your location isn't available. Try a town or postcode."}</p>}
      {listOpen && (
        <div className="mresults" id={`${id}-list`} role="listbox" aria-label="Search results" onMouseDown={(e) => e.preventDefault()}>
          {opts.length === 0 ? <p className="mmsg" role="status">{loading ? "Loading…" : <>Nothing matches &ldquo;{text.trim()}&rdquo;</>}</p>
            : groups.map(([name, o], k) => o.length > 0 && (
              <div key={name} role="group" aria-labelledby={`${id}-${name}`}>
                <p className="mgroup" id={`${id}-${name}`} role="presentation">{name}</p>
                {o.map((x, j) => {
                  const i = first[k] + j;
                  return (
                    <div key={x.key} id={`${id}-o${i}`} role="option" aria-selected={i === active} className={`mopt${x.key === "all" ? " all" : ""}`}
                         onClick={() => choose(x, true)} onMouseMove={() => { if (active !== i) setActive(i); }}>
                      <span>{x.label}</span>{x.sub && <span className="msub">{x.sub}</span>}
                    </div>
                  );
                })}
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
