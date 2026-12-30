"use client";
import dynamic from "next/dynamic";
import { startTransition, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { loadHourlySummary } from "@/components/hourlyData";
import { useNow } from "@/components/RelDay";
import { OfficialBlock, useOfficial } from "@/components/official";
import StaleBanner from "@/components/StaleBanner";
import { useMine } from "@/components/useMine";
import { gaugeState, gaugeStates, keyMatch, keysOf, panelLists, type GaugeState, type KeyItem } from "@/lib/gaugestate";
import type { HourlySummary } from "@/lib/hourly";
import { levelsTime } from "@/lib/levelstime";
import { findRiver, riverKey, riverOf, type RiverEntry } from "@/lib/riverpages";
import { nextEntry, riverHow, type Change, type Entry } from "@/lib/mapnav";
import { HOME_VIEW, kmBetween, TOWN_ZOOM, type MapData, type MapGauge, type View } from "@/lib/mapview";
import type { ThresholdKey } from "@/lib/types";
import type { Thresholds } from "./CardBody";
import GaugeCard, { CardHead, CardState, cardTitle } from "./GaugeCard";
import { HomeLists, NearList, RiverList, Row, type Pick } from "./GaugeList";
import MapKey from "./MapKey";
import MapSearch, { matchGauges, type Choice } from "./MapSearch";
import MapView from "./MapView";
import type { GaugeMap } from "./gaugeMap";
import { loadMapData, loadRiverEntries } from "./mapData";

const RiverPanel = dynamic(() => import("@/components/river/RiverPanel"), { ssr: false, loading: () => <div className="rv-wait" aria-busy="true" /> });

type Labels = Record<ThresholdKey, string>;
type Place = { name: string; at: [number, number] };

const NAV = "rlo:nav";
const subscribe = (cb: () => void) => {
  addEventListener("popstate", cb); addEventListener(NAV, cb);
  return () => { removeEventListener("popstate", cb); removeEventListener(NAV, cb); };
};
const entryOf = (): Entry<Place> => (history.state as { rlo?: Entry<Place> } | null)?.rlo ?? {};
const snapshot = () => `${location.search}\n${JSON.stringify(entryOf())}`;
const serverSnapshot = () => "\n{}";

function nav(p: Change<Place>, how: "push" | "replace") {
  const { url, rlo } = nextEntry(location.href, entryOf(), p, how);
  if (how === "push") history.pushState({ rlo }, "", url); else history.replaceState({ rlo }, "", url);
  dispatchEvent(new Event(NAV));
}
function closeEntry(p: Parameters<typeof nav>[0]) {
  if (entryOf().pushed) history.back(); else nav(p, "replace");
}

const NARROW = "(max-width: 699px)";
const subNarrow = (cb: () => void) => { const m = matchMedia(NARROW); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); };
const MIN_VIS = 26;
const UP = 0.62;

const panelSubs = new Set<() => void>();
const subPanel = (f: () => void) => { panelSubs.add(f); return () => { panelSubs.delete(f); }; };
const readPanel = () => { try { return localStorage.getItem("rlo-panel") !== "open"; } catch { return true; } };

export default function MapHome({ days, labels, thresholds, first, observedTo }: {
  days: string[];
  labels: Labels;
  thresholds: Thresholds;
  first: { rising: MapGauge[]; high: MapGauge[] };
  observedTo: string;
}) {
  const snap = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const now = useNow();
  const { sel, riverId, keyArg, place, q } = useMemo(() => {
    const [search, json] = [snap.slice(0, snap.indexOf("\n")), snap.slice(snap.indexOf("\n") + 1)];
    const u = new URLSearchParams(search), e = JSON.parse(json) as Entry<Place>;
    const g = Number(u.get("g"));
    return { sel: Number.isSafeInteger(g) && g > 0 ? g : null, riverId: u.get("r"), keyArg: u.get("k"), place: e.place ?? null, q: e.q ?? null };
  }, [snap]);

  const keys = useMemo(() => keysOf(keyArg), [keyArg]);
  const toggleKey = (k: KeyItem) => {
    const next = keys.includes(k) ? keys.filter((x) => x !== k) : [...keys, k];
    nav({ k: next.length ? keysOf(next.join(",")).join(",") : null }, "replace");
  };
  const narrow = useSyncExternalStore(subNarrow, () => matchMedia(NARROW).matches, () => false);
  const mine = useMine();
  const [data, setData] = useState<MapData | null>(null);
  const [summary, setSummary] = useState<HourlySummary | null>(null);
  const [asked, setAsked] = useState(false);
  const [entries, setEntries] = useState<RiverEntry[] | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [view, setView] = useState<View>(HOME_VIEW);
  const [sheet, setSheet] = useState<"min" | "peek" | "up" | null>(null);
  const [failed, setFailed] = useState(false);
  const [wideFor, setWideFor] = useState<number | null>(null);
  const wide = wideFor !== null && wideFor === sel;
  const setWide = (v: boolean) => setWideFor(v ? sel : null);
  const folded = useSyncExternalStore(subPanel, () => readPanel(), () => true);
  const fold = (v: boolean) => { try { localStorage.setItem("rlo-panel", v ? "folded" : "open"); } catch {} panelSubs.forEach((f) => f()); };
  const gm = useRef<GaugeMap | null>(null);
  const boxRef = useRef<HTMLDivElement>(null), topRef = useRef<HTMLDivElement>(null), sheetRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const goingUp = useRef(false);

  useEffect(() => {
    loadMapData().then((d) => startTransition(() => setData(d))).catch(() => {});
    const wait = window.setTimeout(() => setAsked(true), 3000);
    loadHourlySummary().then((s) => startTransition(() => { if (s) setSummary(s); setAsked(true); }));
    return () => window.clearTimeout(wait);
  }, []);
  useEffect(() => { if (riverId && !entries) loadRiverEntries().then(setEntries).catch(() => {}); }, [riverId, entries]);

  const states = useMemo(() => (data ? gaugeStates(data, asked ? summary : undefined, now) : null), [data, asked, summary, now]);
  const firstStates = useMemo(() => new Map([...first.rising, ...first.high].map((g) => [g.id, gaugeState(g.s, days, undefined, null, g.id)] as [number, GaugeState])),
                              [first, days]);
  const shown = states ?? firstStates;

  const byId = useMemo(() => new Map((data?.gauges ?? [...first.rising, ...first.high]).map((g) => [g.id, g])), [data, first]);
  const river = useMemo(() => (riverId && entries ? findRiver(entries, riverId) : null), [riverId, entries]);
  const g = sel !== null ? byId.get(sel) : undefined;
  const riverGone = !!riverId && !!entries && !river;
  const mode = sel !== null ? "gauge" : riverId && !riverGone ? "river" : place ? "place" : q ? "q" : "list";
  const opened = wide && mode === "gauge";
  const raised = failed || (opened && narrow) ? "full" : sheet === "min" && mode !== "list" ? "peek" : sheet ?? (mode === "list" ? "min" : "up");
  const [wasMode, setWasMode] = useState(mode);
  if (wasMode !== mode) { setWasMode(mode); if (mode === "list") setSheet(null); }

  const messages = useOfficial();
  const official = useMemo(() => (messages?.by.size ? new Map([...messages.by].map(([id, ms]) => [id, ms[0].sev] as const)) : null), [messages]);
  const riverIds = river ? river.g : null;
  const pin = place?.at ?? null;
  const areas = messages?.msgs.length ? messages : null;
  const [areasOn, setAreasOn] = useState(false);
  const live = useRef({ sel, riverIds, pin, keys, official, areas });
  useEffect(() => {
    live.current = { sel, riverIds, pin, keys, official, areas };
    gm.current?.setSelected(sel);
    gm.current?.setRiver(riverIds);
    gm.current?.setPin(pin);
    gm.current?.setKeys(keys);
    gm.current?.setOfficial(official);
    gm.current?.setAreas(areas);
  }, [sel, riverIds, pin, keys, official, areas]);
  const onReady = (m: GaugeMap | null) => {
    gm.current = m;
    if (m) { m.setSelected(live.current.sel); m.setRiver(live.current.riverIds); m.setPin(live.current.pin); m.setKeys(live.current.keys); m.setOfficial(live.current.official); m.setAreas(live.current.areas); }
  };
  const padding = () => {
    if (!narrow) return { top: 48, bottom: 92, left: (boxRef.current?.hasAttribute("data-fold") ? 0 : sheetRef.current?.offsetWidth ?? 380) + 48, right: 48 };
    const h = boxRef.current?.clientHeight ?? 700;
    const bottom = goingUp.current ? h * UP : visOf(raised);
    const key = (boxRef.current?.querySelector<HTMLElement>(".mkey")?.offsetHeight ?? 36) + 8;
    return { top: (topRef.current?.offsetHeight ?? 100) + 12, bottom: bottom + key + 12, left: 24, right: 24 };
  };
  const up = (f: () => void) => { goingUp.current = true; setSheet("up"); f(); goingUp.current = false; };

  const boxOf = (r: RiverEntry): RiverEntry["bbox"] => {
    const at = r.g.map((id) => byId.get(id)).filter((x): x is MapGauge => !!x), xs = at.map((x) => x.lon), ys = at.map((x) => x.lat);
    return at.length === r.g.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : r.bbox;
  };

  // Decided on the first run, before the map writes its own position into the hash.
  const arrived = useRef<boolean | null>(null);
  useEffect(() => {
    if (arrived.current === null) {
      const u = new URLSearchParams(location.search);
      arrived.current = /^#[\d.]+\/-?[\d.]+\/-?[\d.]+/.test(location.hash) || (!u.get("g") && !u.get("r"));
    }
    if (arrived.current) return;
    if (sel !== null && data) { arrived.current = true; const x = data.gauges.find((y) => y.id === sel); if (x) up(() => gm.current?.flyTo([x.lon, x.lat], TOWN_ZOOM)); }
    else if (sel === null && river && data) { arrived.current = true; up(() => gm.current?.fitBox(boxOf(river))); }
  });

  const pickFromList: Pick = (x) => {
    nav({ g: x.id }, sel === null ? "push" : "replace");
    up(() => gm.current?.flyTo([x.lon, x.lat], TOWN_ZOOM));
  };
  const onMapSelect = (id: number | null) => {
    if (id === null) { if (sel !== null) closeEntry({ g: null }); else if (mode === "river") closeFocus(); return; }
    const x = byId.get(id);
    nav(river && !river.g.includes(id) ? { g: id, r: null } : { g: id }, sel === null ? "push" : "replace");
    if (x && narrow) up(() => gm.current?.flyTo([x.lon, x.lat], 0));
    else if (x) { setSheet("up"); clearSoon([x.lon, x.lat]); }
  };
  const onMapRiver = (gauge: number) => {
    if (narrow) setSheet("peek");
    loadRiverEntries().then((es) => {
      setEntries(es);
      const r = riverOf(es, gauge);
      if (r) nav({ r: riverKey(r), g: null, place: null, q: null }, riverHow(location.href));
      else if (riverHow(location.href) === "replace") closeFocus();
    }).catch(() => {});
  };
  const pickId = (id: number) => { const x = byId.get(id); if (x) pickFromList(x); };
  const onHover = useCallback((id: number | null) => gm.current?.setHover(id), []);
  const clearSoon = (at: [number, number], wait = 0) => { window.setTimeout(() => gm.current?.clearOf(at, sheetRef.current?.offsetWidth ?? 380, 70), wait); };
  const closeCard = () => closeEntry({ g: null });
  // Escape removes the element that held the focus, so hand the focus to the gauge's row or the list button.
  const refocus = useRef<number | null>(null);
  useEffect(() => {
    const id = refocus.current;
    if (id === null || sel !== null) return;
    refocus.current = null;
    const box = boxRef.current, rows = `.sheet a[href="/station/${id}"]`, btns = ".grip, .foldbtn";
    const seen = (q: string) => [...(box?.querySelectorAll<HTMLElement>(q) ?? [])].find((e) => e.checkVisibility({ visibilityProperty: true }));
    ((box?.hasAttribute("data-fold") ? undefined : seen(rows)) ?? seen(btns) ?? seen(".fochead h2"))?.focus();
  }, [sel]);
  const closeFocus = () => {
    if (mode === "river") { setSheet(null); gm.current?.setHover(null); toMap.current = true; }
    const p = { r: null, g: null, place: null, q: null };
    if (entryOf().clean) closeEntry(p); else nav(p, "replace");
  };
  const toMap = useRef(false);
  useEffect(() => {
    if (mode !== "list" || !toMap.current) return;
    toMap.current = false;
    if (document.activeElement && document.activeElement !== document.body) return;
    [...(boxRef.current?.querySelectorAll<HTMLElement>(".grip, .foldbtn") ?? [])].find((e) => e.checkVisibility())?.focus({ preventScroll: true });
  }, [mode]);
  const escape = useRef(() => {});
  useEffect(() => { escape.current = () => closeFocus(); });
  useEffect(() => {
    if (mode !== "river") return;
    const f = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) escape.current(); };
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  }, [mode]);
  const choose = (c: Choice) => {
    if (c.k === "gauge") { pickFromList(c.g); return; }
    if (c.k === "river") {
      loadRiverEntries().then(setEntries).catch(() => {});
      nav({ r: riverKey(c.r), g: null, place: null, q: null }, "push");
      up(() => gm.current?.fitBox(boxOf(c.r)));
    } else if (c.k === "place") {
      nav({ r: null, g: null, place: { name: c.name, at: c.at }, q: null }, "push");
      up(() => gm.current?.flyTo(c.at, TOWN_ZOOM));
    } else {
      nav({ r: null, g: null, place: null, q: c.q }, "push");
      setSheet("up");
    }
  };

  const saved = useMemo(() => (data ? mine.gauges.map((id) => byId.get(id)).filter((x): x is MapGauge => !!x) : []), [data, mine.gauges, byId]);
  const lists = useMemo(() => (data && states ? panelLists(data.gauges, states, view.bounds, view.center, now, keys) : first), [data, states, view, first, now, keys]);
  const savedShown = useMemo(() => (keys.length ? saved.filter((x) => keyMatch(shown.get(x.id), keys)) : saved), [saved, keys, shown]);
  const near = useMemo(() => {
    if (!place || !data) return [];
    return data.gauges.map((x) => ({ g: x, km: kmBetween(place.at[1], place.at[0], x.lat, x.lon) }))
      .filter((x) => x.km <= 25).sort((a, b) => a.km - b.km).slice(0, 12);
  }, [place, data]);
  const matched = useMemo(() => (q && data ? matchGauges(data.gauges, q) : []), [q, data]);
  const listProps = { states: shown, now, pick: pickFromList };

  // The sheet slides by one CSS property (--sheeth), a frame at a time, without rendering React until the finger
  // lifts.
  const headRef = useRef<HTMLDivElement>(null);
  const PEEK = { list: 140, gauge: 52, river: 64 } as Record<string, number>;
  const visOf = (r: string) => {
    const full = fullH(), upH = Math.min(full, Math.round((boxRef.current?.clientHeight ?? 700) * UP));
    return r === "min" ? MIN_VIS : r === "peek" ? Math.min(upH, (headRef.current?.offsetHeight ?? 40) + (PEEK[mode] ?? 140)) : r === "full" ? full : upH;
  };
  const fullH = () => Math.max(120, (boxRef.current?.clientHeight ?? 700) - (topRef.current?.offsetHeight ?? 0) - 8);
  const showVis = (px: number) => boxRef.current?.style.setProperty("--sheeth", `${Math.round(px)}px`);
  const layFor = (px: number) => boxRef.current?.style.setProperty("--rest", `${Math.round(px)}px`);
  const rest = (r: string) => { const v = visOf(r); layFor(v); showVis(v); };
  const start = useRef<{ y: number; h: number; t: number; moved: boolean; id: number; from: string; now: number; raf: number; max: number } | null>(null);
  const dragged = useRef(false);
  const onDown = (e: React.PointerEvent) => {
    if (!narrow || failed || (e.target as HTMLElement).closest("a, button:not(.grip), input")) return;
    const box = boxRef.current, sh = sheetRef.current;
    const h = box && sh ? box.getBoundingClientRect().bottom - sh.getBoundingClientRect().top : 0;
    start.current = { y: e.clientY, h, t: e.timeStamp, moved: false, id: e.pointerId, from: raised, now: h, raf: 0, max: mode === "gauge" ? fullH() : visOf("up") };
  };
  const onMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const dy = s.y - e.clientY;
    if (!s.moved && Math.abs(dy) < 6) return;
    if (!s.moved) { s.moved = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); boxRef.current?.setAttribute("data-dragging", ""); layFor(s.max); }
    s.now = Math.max(mode === "list" ? MIN_VIS : 96, Math.min(s.max, s.h + dy));
    if (!s.raf) s.raf = requestAnimationFrame(() => { s.raf = 0; if (start.current === s) showVis(s.now); });
  };
  const endDrag = () => { const s = start.current; if (s?.raf) cancelAnimationFrame(s.raf); start.current = null; boxRef.current?.removeAttribute("data-dragging"); };
  const onUp = (e: React.PointerEvent) => {
    const s = start.current;
    endDrag();
    if (!s || !s.moved) return;
    dragged.current = true;
    const dy = s.y - e.clientY, v = dy / Math.max(1, e.timeStamp - s.t);
    const h = boxRef.current?.clientHeight ?? 700;
    const low = mode === "list" ? "min" : "peek";
    const can = mode === "gauge", pos = s.h + dy, upH = visOf("up");
    const to = v > 0.3 ? (s.from === "min" ? "peek" : s.from === "peek" || !can ? "up" : "full") : v < -0.3 ? (s.from === "full" ? "up" : s.from === "up" ? "peek" : low)
      : can && pos > (upH + s.max) / 2 ? "full" : pos > h * UP * 0.6 ? "up" : pos < 90 ? low : "peek";
    rest(to);
    if (can) setWide(to === "full");
    if (to !== "full") setSheet(to);
  };
  const toggle = () => {
    if (dragged.current) { dragged.current = false; return; }
    if (raised === "full") return;
    setSheet(raised === "min" ? "peek" : raised === "up" ? (mode === "list" ? "min" : "peek") : "up");
  };
  useEffect(() => { if (raised === "peek" && bodyRef.current) bodyRef.current.scrollTop = 0; }, [raised]);
  useEffect(() => {
    const box = boxRef.current, sh = sheetRef.current, top = topRef.current, head = headRef.current;
    if (!box || !sh || !top || !head) return;
    const set = () => { box.style.setProperty("--fullh", `${fullH()}px`); if (!start.current?.moved) rest(raised); box.style.setProperty("--toph", `${top.offsetHeight}px`); };
    const ro = new ResizeObserver(set);
    ro.observe(sh); ro.observe(top); ro.observe(head); set();
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raised, mode]);

  const title = mode === "gauge" ? cardTitle(sel!, g) : mode === "river" ? (river?.label ?? "") : mode === "place" ? `Near ${place!.name}` : mode === "q" ? `Gauges matching “${q}”` : "";
  const fieldLabel = mode === "river" ? river?.label ?? "" : mode === "place" && place!.name !== "you" ? place!.name : mode === "q" ? q ?? "" : "";

  return (
    <div className="mh" ref={boxRef} data-sheet={raised} data-mode={mode} data-wide={opened ? "" : undefined} data-fold={folded && !failed && mode === "list" ? "" : undefined} data-nomap={failed ? "" : undefined}
         onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented) { if (mode === "gauge") { refocus.current = sel; closeCard(); } else if (mode !== "list" && mode !== "river") closeFocus(); } }}>
      <h1 className="sr">River level outlook map</h1>
      <p className="sr" aria-live="polite">{mode === "river" || mode === "place" || mode === "q" ? title : ""}</p>
      <div className="mh-top" ref={topRef}>
        <MapSearch data={data} label={fieldLabel} onChoose={choose} onClear={() => { if (mode !== "list") closeFocus(); }} />
      </div>

      <section className="sheet" ref={sheetRef} aria-label={mode === "list" ? "Gauges" : title}
               onFocus={(e) => { if (narrow && raised === "peek" && (e.target as HTMLElement).matches(":focus-visible")) setSheet("up"); }}>
        <div className="sh-head" ref={headRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { endDrag(); rest(raised); }}
             onClick={(e) => { if (narrow && !(e.target as HTMLElement).closest("a, button, input")) toggle(); else dragged.current = false; }}>
          <button type="button" className="grip" aria-expanded={raised === "up" || raised === "full"} onClick={toggle}>
            <span className="sr">{raised === "min" ? "Show the list" : raised === "up" ? "Lower the list" : "Raise the list"}</span>
          </button>
          <StaleBanner observedTo={observedTo} />
          {mode === "gauge" && <CardHead id={sel!} title={title} onClose={closeCard} focus wide={opened} onWide={() => { setWide(!opened); if (!opened && g && !narrow) clearSoon([g.lon, g.lat], 240); }} />}
          {mode === "gauge" && <CardState id={sel!} st={shown.get(sel!)} />}
          {(mode === "river" || mode === "place" || mode === "q") && (
            <div className="fochead">
              <button type="button" className="cback" onClick={closeFocus}>‹ Back</button>
              <h2 tabIndex={-1}>{title}{mode === "river" && river && <span className="cnt"> {river.g.length}</span>}</h2>
              {mode === "river" && river?.slug && <a className="rivlink" href={`/river/${river.slug}`}>River page ›</a>}
              <button type="button" className="cclose" aria-label="Close" onClick={closeFocus}>
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 4l10 10M14 4L4 14" /></svg>
              </button>
            </div>
          )}
        </div>

        <div className="sh-body" ref={bodyRef}>
          {failed && mode === "list" && <p className="mapfail">The map could not load on this device.</p>}
          {mode === "gauge" && <OfficialBlock id={sel!} />}
          {mode === "gauge" && <GaugeCard key={sel!} id={sel!} wide={opened} onWide={() => { setWide(true); if (g && !narrow) clearSoon([g.lon, g.lat], 240); }} thresholds={thresholds} observedTo={observedTo}
                                          stateOf={(id) => shown.get(id)} onPick={(id) => { const x = byId.get(id); if (x) pickFromList(x); }} />}
          {mode === "river" && (river ? <RiverPanel river={riverKey(river)} hi={over} onHover={onHover} onPick={pickId}><RiverList river={river} byId={byId} {...listProps} /></RiverPanel> : <p className="sub">Loading…</p>)}
          {mode === "place" && (!data ? <p className="sub">Loading…</p> : near.length ? <NearList near={near} {...listProps} /> : <p className="sub">No gauge within 25 km</p>)}
          {mode === "q" && (!data ? <p className="sub">Loading…</p> : <ul className="lrows">{matched.map((x) => <Row key={x.id} g={x} st={shown.get(x.id)} now={now} pick={pickFromList} />)}</ul>)}
          <div className="hlists" hidden={mode !== "list"}>
            <HomeLists saved={savedShown} rising={lists.rising} high={lists.high} filtered={keys.length > 0} {...listProps} />
            <p className="listfoot"><a href="/rivers">Rivers A to Z</a> · <a href="/about#sources">Sources and privacy ›</a></p>
          </div>
        </div>

        <p className="sh-foot"><b>Not a flood warning</b> · <a href="https://check-for-flooding.service.gov.uk/">Official warnings ›</a>
          <span className="wide-inline"> · <a href="/rivers">Rivers A to Z</a> · <a href="/about#sources">Sources and privacy ›</a></span></p>
      </section>

      <div className="mh-map">
        {!failed && <button type="button" className="foldbtn" aria-expanded={!(folded && mode === "list")} aria-label={folded && mode === "list" ? "Show the list" : "Hide the list"}
                hidden={mode !== "list"} onClick={() => fold(!folded)}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4L6 9l5 5" /></svg>
        </button>}
        {!failed && <MapView states={states} labels={labels} hash className="mapcanvas" onSelect={onMapSelect} onView={setView} onAreas={setAreasOn} onRiver={onMapRiver} onViewGauge={pickId}
                 onHover={mode === "river" ? setOver : undefined}
                 onFail={() => setFailed(true)} onReady={onReady} padding={padding} />}
        <p className="mapnote"><b>Not a flood warning</b> · <a href="https://check-for-flooding.service.gov.uk/">Official warnings ›</a></p>
        {!failed && <MapKey keys={keys} official={!!official} areas={areasOn} when={levelsTime(summary ? summary.issue : asked ? null : undefined, observedTo, now)} onToggle={toggleKey} onClear={() => nav({ k: null }, "replace")} />}
      </div>
    </div>
  );
}
