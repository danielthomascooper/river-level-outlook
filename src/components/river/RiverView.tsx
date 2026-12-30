"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { GaugeMap } from "@/components/map/gaugeMap";
import { useOfficial } from "@/components/official";
import type { RiverMapData, RiverRowsData } from "@/lib/riverrows";
import { hasWebGL } from "@/lib/webgl";
import RiverRows from "./RiverRows";

const MapView = dynamic(() => import("@/components/map/MapView"), { ssr: false });
const LABELS = { q90: "Raised", q95: "High", q99: "Very high" };

const KEY = "rlo-rivermap", subs = new Set<() => void>();
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const isFolded = () => { try { return (localStorage.getItem(KEY) ?? ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData || matchMedia("(max-width: 999px)").matches ? "folded" : "")) === "folded"; } catch { return false; } };
const setFolded = (v: boolean) => { try { localStorage.setItem(KEY, v ? "folded" : "open"); } catch {} subs.forEach((f) => f()); };

export default function RiverView({ data, slug, name }: { data: RiverRowsData; slug: string; name: string }) {
  const [hi, setHi] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [map, setMap] = useState<RiverMapData | null | undefined>(undefined);
  const folded = useSyncExternalStore(sub, isFolded, () => false);
  const box = useRef<HTMLDivElement>(null), gm = useRef<GaugeMap | null>(null);

  useEffect(() => {
    if (folded || map !== undefined) return;
    let on = true, idle = 0;
    const get = () => {
      if (!hasWebGL()) { setMap(null); return; }
      fetch(`/river-data/${slug}.map.json`).then((r) => (r.ok ? (r.json() as Promise<RiverMapData>) : null)).catch(() => null).then((d) => { if (on) setMap(d); });
    };
    const start = () => { idle = window.setTimeout(() => ("requestIdleCallback" in window ? requestIdleCallback(() => { if (on) get(); }, { timeout: 2000 }) : get()), 200); };
    if (document.readyState === "complete") start(); else addEventListener("load", start, { once: true });
    return () => { on = false; clearTimeout(idle); removeEventListener("load", start); };
  }, [folded, slug, map]);

  const messages = useOfficial();
  const official = useMemo(() => (messages?.by.size ? new Map([...messages.by].map(([id, ms]) => [id, ms[0].sev] as const)) : null), [messages]);
  const latest = useRef(official);
  useEffect(() => { latest.current = official; gm.current?.setOfficial(official); }, [official]);

  const ring = (id: number | null) => { setHi(id); gm.current?.setSelected(id); };
  const onSelect = (id: number | null) => {
    ring(id);
    if (id === null) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.current?.querySelector(`li[data-id="${id}"]`)?.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
  };
  const onReady = useCallback((m: GaugeMap | null) => { gm.current = m; if (m && map) { m.setRiver(map.map.gauges.map((g) => g.id)); m.setOfficial(latest.current); } }, [map]);
  const onFail = useCallback(() => setMap(null), []);

  return (
    <div className="rv-page" ref={box} data-nomap={map === null ? "" : undefined}>
      <section className="rv-map" aria-label={`Map: ${name}`} data-fold={folded ? "" : undefined}>
        <div className="rv-bar">
          {map !== null && <button type="button" className="rv-fold" aria-expanded={!folded} onClick={() => setFolded(!folded)}>
            Map<svg aria-hidden="true" width="14" height="14" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7l5 5 5-5" /></svg>
          </button>}
          <a href={`/?r=${slug}`}>Open on the main map ›</a>
        </div>
        {map !== null && !folded && <div className="rv-mapbox">{map && <MapView only={map} labels={LABELS} cooperative className="rv-canvas" onSelect={onSelect} onHover={setOver} onReady={onReady} onFail={onFail} />}</div>}
      </section>
      <RiverRows {...data} hi={over ?? hi} onHover={(id) => { if (id !== null) ring(id); }} />
    </div>
  );
}
