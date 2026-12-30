"use client";
import "@/components/gauge/gauge.css";
import { useEffect, useMemo, useState } from "react";
import ChancesTable from "@/components/gauge/ChancesTable";
import { captionText, forecastText, GaugeChart, updatedText, useGaugeView, viewInOf } from "@/components/gauge/GaugeView";
import { HeldRow } from "@/components/gauge/HeldView";
import { levelRows, LevelsTable, NearbyList } from "@/components/gauge/Levels";
import { MarkIcon } from "@/components/gauge/Mark";
import StatusRow from "@/components/gauge/StatusRow";
import { useGauge } from "@/components/gaugeData";
import { useNow } from "@/components/RelDay";
import { atText } from "@/lib/answer";
import { controlledM } from "@/lib/controlled.mjs";
import { markOf, withPath, type GaugeState } from "@/lib/gaugestate";
import { heldShort } from "@/lib/held";
import type { Official, StationDetail, ThresholdKey } from "@/lib/types";
import { peakLabel } from "@/lib/when";

export type Thresholds = { key: ThresholdKey; label: string; days_per_year: number }[];

let officialP: Promise<Record<string, Official>> | null = null;
const loadOfficial = () => (officialP ??= fetch("/geo/levels.json").then((r) => (r.ok ? r.json() : {})).catch(() => { officialP = null; return {}; }));

export function CardStatus({ id, st }: { id: number; st: GaugeState | undefined }) {
  const g = useGauge(id), now = useNow();
  if (g.state !== "ok") return <StatusRow id={id} st={st} level={null} time={null} trend={null} now={now} />;
  return <FullStatus d={g.data} st={st} />;
}
function FullStatus({ d, st }: { d: StationDetail; st: GaugeState | undefined }) {
  const vin = useMemo(() => viewInOf(d), [d]);
  const v = useGaugeView(vin), { ready, a, now } = v;
  if (ready && vin.held) return <HeldRow v={v} st={st} faulty={!!vin.held.faulty} />;
  const lv = ready ? a.level : null;
  return <StatusRow id={d.station.id} st={ready ? withPath(st, v.drawH, lv?.band ?? null, now) : st} level={lv} time={lv && lv.t !== null ? atText(lv.t, now) : null} trend={a.trend} high={ready ? a.high : null} now={now} />;
}

export default function CardBody({ d, wide, thresholds, observedTo, stateOf, onPick }: {
  d: StationDetail; wide: boolean; thresholds: Thresholds; observedTo: string;
  stateOf: (id: number) => GaugeState | undefined; onPick?: (id: number) => void;
}) {
  const vin = useMemo(() => viewInOf(d), [d]);
  const v = useGaugeView(vin);
  const s = d.station, held = s.status === "held";
  const [official, setOfficial] = useState<Record<string, Official> | null>(null);
  useEffect(() => { if (wide && !official) loadOfficial().then(setOfficial); }, [wide, official]);
  if (!v.ready) return <div className="cchart-wait" aria-busy="true" />;
  const nowM = s.level_now_m ?? d.forecast?.level_now_m ?? null;
  const near = s.nearby ?? [];
  return (
    <>
      {held && <p className="cnow">{heldShort(s, v.a.speaks !== "none")}</p>}
      <GaugeChart td={v.td} caption={captionText(v)} forecast={forecastText(v)} updated={wide ? updatedText(v, vin) : undefined} />
      {wide && (
        <div className="cwide">
          <section className="gsec" aria-labelledby="c-lv-h">
            <h3 id="c-lv-h">Levels</h3>
            <LevelsTable rows={levelRows(s, thresholds, official?.[String(s.id)] ?? null, !held && nowM !== null ? { name: peakLabel(observedTo), m: nowM } : null)} />
          </section>
          {near.length > 0 && (
            <section className="gsec" aria-labelledby="c-nb-h">
              <h3 id="c-nb-h">Nearby</h3>
              <NearbyList near={near} onPick={onPick} mark={(id) => { const st = stateOf(id); return <MarkIcon mark={st ? markOf(st) : null} size={18} room />; }} />
            </section>
          )}
          {!held && s.accuracy?.chances !== false && controlledM(s.id) === null && vin.leads.length > 0 && (
            <details className="group">
              <summary>Details</summary>
              <ChancesTable id={s.id} leads={vin.leads} chances />
            </details>
          )}
        </div>
      )}
    </>
  );
}
