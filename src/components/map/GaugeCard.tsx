"use client";
import dynamic from "next/dynamic";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import StatusRow from "@/components/gauge/StatusRow";
import { useNow } from "@/components/RelDay";
import ShareButton from "@/components/ShareButton";
import StarButton from "@/components/StarButton";
import { useGauge } from "@/components/gaugeData";
import { stationTitle } from "@/lib/format";
import type { GaugeState } from "@/lib/gaugestate";
import { neighbours, type MapGauge } from "@/lib/mapview";
import { loadMapData, loadRiversIndex } from "./mapData";
import type { StationDetail } from "@/lib/types";
import type { Thresholds } from "./CardBody";

const CardBody = dynamic(() => import("./CardBody"), { ssr: false, loading: () => <div className="cchart-wait" aria-busy="true" /> });
const CardStatusLazy = lazy(() => import("./CardBody").then((m) => ({ default: m.CardStatus })));
const inside = (k: number) => (k === 0 ? "was never inside our range" : `was inside our range ${k === 1 ? "once" : k === 2 ? "twice" : `${k} times`}`);

export function CardHead({ id, title, onClose, focus, wide, onWide }: {
  id: number; title: string; onClose: () => void; focus: boolean; wide: boolean; onWide: () => void;
}) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (focus) h.current?.focus({ preventScroll: true }); }, [id, focus]);
  return (
    <div className="cardhead">
      <button type="button" className="cback" onClick={onClose}>‹ Back</button>
      <h2 ref={h} tabIndex={-1}>{title}</h2>
      <StarButton id={id} title={title} compact />
      <ShareButton key={id} id={id} title={title} />
      <button type="button" className="cwide-btn" aria-pressed={wide} aria-label={wide ? "Close up the card" : "Open out the card"} title={wide ? "Close up" : "Open out"} onClick={onWide}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {wide ? <path d="M7 2v5H2M11 16v-5h5M7 7 2 2M11 11l5 5" /> : <path d="M11 2h5v5M7 16H2v-5M16 2l-6 6M2 16l6-6" />}
        </svg>
      </button>
      <button type="button" className="cclose" aria-label="Close" onClick={onClose}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 4l10 10M14 4L4 14" /></svg>
      </button>
    </div>
  );
}

export function CardState({ id, st }: { id: number; st: GaugeState | undefined }) {
  const now = useNow();
  const lite = <StatusRow id={id} st={st} level={null} time={null} trend={null} now={now} />;
  return <div className="cstate"><Suspense fallback={lite}><CardStatusLazy id={id} st={st} /></Suspense></div>;
}

type Near = { id: number; title: string } | null;
function useNeighbours(id: number): { up: Near; down: Near } | null {
  const [v, setV] = useState<{ id: number; nb: { up: Near; down: Near } | null } | null>(null);
  useEffect(() => {
    let on = true;
    Promise.all([loadRiversIndex(), loadMapData()]).then(([ix, md]) => {
      if (!on) return;
      const nb = neighbours(ix.rivers, id);
      const near = (gid: number | null): Near => {
        const g = gid === null ? undefined : md.gauges.find((x) => x.id === gid);
        return g ? { id: g.id, title: stationTitle({ river: g.r, name: g.n, id: g.id }) } : null;
      };
      setV({ id, nb: nb ? { up: near(nb.up), down: near(nb.down) } : null });
    }).catch(() => {});
    return () => { on = false; };
  }, [id]);
  return v && v.id === id ? v.nb : null;
}

interface CardProps {
  wide: boolean; thresholds: Thresholds; observedTo: string;
  stateOf: (id: number) => GaugeState | undefined; onPick?: (id: number) => void;
  onWide?: () => void;
}

function Body({ d, onPick, onWide, ...rest }: { d: StationDetail } & CardProps) {
  const s = d.station;
  const held = s.status === "held";
  const tr = d.track_record;
  const tested = s.engine !== "level_only" && tr && tr.n >= 30 && (tr.in90_raised_n ?? 0) >= 3;
  const nb = useNeighbours(s.id);
  const link = (n: NonNullable<Near>) => (
    <a href={`/station/${n.id}`} onClick={(e) => {
      if (!onPick || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault(); onPick(n.id);
    }}>{n.title}</a>
  );
  return (
    <>
      <CardBody d={d} onPick={onPick} {...rest} />
      {nb && (nb.up || nb.down) && (
        <p className="cnear">
          {nb.up && <span>Upstream: {link(nb.up)}</span>}
          {nb.down && <span>Downstream: {link(nb.down)}</span>}
        </p>
      )}
      {tested && (
        <p className="ctrack">
          On {tr.in90_raised_n} high-water days here, the peak {inside(tr.in90_raised_k ?? 0)}. <a href={s.source === "nrw" ? "/accuracy#wales" : s.tier === "new" ? "/accuracy#newer" : "/accuracy"}>Accuracy ›</a>
        </p>
      )}
      <p className="clinks">
        {!rest.wide && <a className="btn" href={`/station/${s.id}`}
          onClick={(e) => { if (onWide && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) { e.preventDefault(); onWide(); } }}>{held ? "Gauge page ›" : "Full forecast ›"}</a>}
        {s.ea_live_url && <a className="btn" href={s.ea_live_url}>Live level ›</a>}
      </p>
    </>
  );
}

export default function GaugeCard({ id, ...p }: { id: number } & CardProps) {
  const d = useGauge(id);
  if (d.state === "loading") return <div className="cwait" aria-busy="true"><p className="sub">Loading…</p></div>;
  if (d.state !== "ok") {
    return (
      <p className="cnow">{d.state === "missing" ? "This gauge is no longer on this site." : "This gauge could not be loaded."}{" "}
        {d.state !== "missing" && <a href={`/station/${id}`}>Its page ›</a>}</p>
    );
  }
  return <Body d={d.data} {...p} />;
}

export const cardTitle = (id: number, g?: MapGauge) => (g ? stationTitle({ river: g.r, name: g.n, id }) : `Gauge ${id}`);
