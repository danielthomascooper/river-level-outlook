import { useState } from "react";
import { MarkIcon } from "@/components/gauge/Mark";
import { OfficialLine } from "@/components/official";
import { stationTitle } from "@/lib/format";
import { BAND_NAMES, markOf, stateWords, type GaugeState } from "@/lib/gaugestate";
import type { MapGauge, RiverGroup } from "@/lib/mapview";

export type Pick = (g: MapGauge) => void;
export type States = Map<number, GaugeState> | null;

const onRow = (g: MapGauge, pick: Pick) => (e: React.MouseEvent<HTMLAnchorElement>) => {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  pick(g);
};

export function Row({ g, st, now, pick, title, note }: {
  g: MapGauge; st: GaugeState | undefined; now: number | null; pick: Pick;
  title?: string; note?: string;
}) {
  const w = st ? stateWords(st, now) : null;
  return (
    <li className="lrow">
      <a href={`/station/${g.id}`} onClick={onRow(g, pick)}>
        <span className="sym"><MarkIcon mark={st ? markOf(st) : null} size={18} room /></span>
        <span className="lname">{title ?? stationTitle({ river: g.r, name: g.n, id: g.id })}{note && <small>{note}</small>}<OfficialLine id={g.id} /></span>
        {w && (
          <span className="lst">
            <span className="sr">, </span><span className={`lw${w.band}`}>{w.main}</span>
            {w.sub && <small><span className="sr">, </span>{w.sub}</small>}
            {st && st.fall !== null && !st.up && <span className="sr">, falling to {BAND_NAMES[st.fall]}</span>}
          </span>
        )}
      </a>
    </li>
  );
}

const CAP = 5, MORE = 10;

function Section({ id, title, items, states, now, pick, cap = CAP }: {
  id: string; title: string; items: MapGauge[]; states: States; now: number | null; pick: Pick; cap?: number;
}) {
  const [n, setN] = useState(cap);
  if (!items.length) return null;
  return (
    <section className="plist" aria-labelledby={`pl-${id}`}>
      <h2 id={`pl-${id}`}>{title}</h2>
      <ul className="lrows">{items.slice(0, n).map((g) => <Row key={g.id} g={g} st={states?.get(g.id)} now={now} pick={pick} />)}</ul>
      {items.length > n && <button type="button" className="lmore" onClick={() => setN(n + MORE)}>More</button>}
    </section>
  );
}

export function HomeLists({ saved, rising, high, states, now, pick, filtered = false }: {
  saved: MapGauge[]; rising: MapGauge[]; high: MapGauge[]; states: States; now: number | null; pick: Pick;
  filtered?: boolean;
}) {
  return (
    <>
      <Section id="mine" title="My gauges" items={saved} states={states} now={now} pick={pick} cap={Infinity} />
      <Section id="rising" title="Rising" items={rising} states={states} now={now} pick={pick} />
      <Section id="high" title="Highest now" items={high} states={states} now={now} pick={pick} />
      {!saved.length && !rising.length && !high.length && <p className="sub pempty">{filtered ? "None here" : "All gauges here normal"}</p>}
    </>
  );
}

export function RiverList({ river, byId, states, now, pick }: {
  river: RiverGroup; byId: Map<number, MapGauge>; states: States; now: number | null; pick: Pick;
}) {
  const known = river.est ? river.o ?? 0 : river.g.length;
  const row = (id: number) => {
    const g = byId.get(id);
    return g ? <Row key={id} g={g} st={states?.get(id)} now={now} pick={pick} title={g.n ?? stationTitle({ river: g.r, name: g.n, id })} /> : null;
  };
  return (
    <>
      {known > 0 && <ol className="lrows course">{river.g.slice(0, known).map(row)}</ol>}
      {known < river.g.length && <ul className="lrows">{river.g.slice(known).map(row)}</ul>}
    </>
  );
}

export function NearList({ near, states, now, pick }: {
  near: { g: MapGauge; km: number }[]; states: States; now: number | null; pick: Pick;
}) {
  return (
    <ul className="lrows">
      {near.map(({ g, km }) => <Row key={g.id} g={g} st={states?.get(g.id)} now={now} pick={pick} note={km < 1 ? "under 1 km" : `${Math.round(km)} km`} />)}
    </ul>
  );
}
