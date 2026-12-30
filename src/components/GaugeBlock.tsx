"use client";
import Link from "next/link";
import { useLiveLeads } from "@/components/RelDay";
import LevelsTable, { govNote, LEVELS_NOTE } from "@/components/LevelsTable";
import { OfficialBlock } from "@/components/official";
import { useGauge } from "@/components/gaugeData";
import { useHourly } from "@/components/gauge/hooks";
import { useNow } from "@/components/RelDay";
import WindowBars from "@/components/WindowBars";
import { fmtChange, fmtDay, heldLine, heldText, NOW_TEXT, stationTitle } from "@/lib/format";
import { bandAt, hourlyAge } from "@/lib/answer";
import { controlledM } from "@/lib/controlled.mjs";
import { bandName } from "@/lib/gaugestate";
import { hourlySeries } from "@/lib/live";
import { isWindow, removeGauge, type Height, type Level, type Window } from "@/lib/mine";
import { describeDay, peakText } from "@/lib/outlook";
import type { ThresholdKey } from "@/lib/types";
import { observedToOf, peakLabel } from "@/lib/when";

function Windows({ id, windows }: { id: number; windows: Window[] }) {
  const { files } = useHourly(id);
  const now = useNow();
  if (now === null || files === undefined) return null;
  const h = hourlyAge(files.gauge, now).use ? files.gauge : null;
  return <WindowBars windows={windows} file={h} level={hourlySeries(h?.obs).at(-1) ?? null} now={now} />;
}

export default function GaugeBlock({ id, labels, levels, withRemove = false }: {
  id: number; labels: Record<ThresholdKey, string> | null; levels?: Level[]; withRemove?: boolean;
}) {
  const g = useGauge(id);
  const live = useLiveLeads(g.state === "ok" && g.data.station.status !== "held" ? g.data.forecast?.leads ?? [] : []);
  if (g.state === "loading") return <li className="gauge"><p className="sub">Loading gauge {id}…</p></li>;
  if (g.state !== "ok") {
    return (
      <li className="gauge">
        <p><b>Gauge {id}</b> {g.state === "missing" ? "is no longer on this site." : "could not be loaded just now."}{" "}
          <button type="button" className="btn small" onClick={() => removeGauge(id)}>Remove<span className="sr"> gauge {id}</span></button></p>
      </li>
    );
  }
  const { station: s, forecast } = g.data;
  const held = s.status === "held";
  const top = controlledM(s.id), at = top === null ? null : bandAt(s.level_now_m ?? null, [], top);
  const noCh = s.accuracy?.chances === false;
  const leads = held || !forecast ? [] : live;
  const change = fmtChange(s.change_m);
  const gov = govNote(s.gov_offset_m);
  const heights = (levels ?? []).filter((l): l is Height => !isWindow(l)), windows = (levels ?? []).filter(isWindow);
  return (
    <li className="gauge">
      <h3><Link href={`/station/${s.id}`}>{stationTitle(s)}</Link></h3>
      {s.source !== "nrw" && <OfficialBlock id={s.id} />}
      {held ? (
        <p>{heldText(heldLine(s))}</p>
      ) : (
        <p className="chg">{peakLabel(observedToOf(g.data.issue))}: {[at !== null ? bandName(at, true) : top === null && s.now_status ? NOW_TEXT[s.now_status] : "",
          change && (change === "steady" ? "same as the day before" : `${change} on the day before`)].filter(Boolean).join(" · ") || "–"}</p>
      )}
      {!held && labels && (
        <ul className="days">
          {leads.map((l) => noCh || top !== null
            ? <li key={l.lead}><b>{fmtDay(l.date)}</b>: {peakText(l)}</li>
            : <li key={l.lead}><b>{fmtDay(l.date)}</b>: {describeDay(l, labels).text}</li>)}
        </ul>
      )}
      {levels && levels.length > 0 && (
        <>
          <p className="sub"><b>My levels</b></p>
          {windows.length > 0 && <Windows id={id} windows={windows} />}
          {heights.length > 0 && (
            <>
              <LevelsTable levels={heights} leads={leads} noChances={noCh} held={held} />
              <p className="sub">{LEVELS_NOTE}</p>
            </>
          )}
          {gov && <p className="sub">{gov}</p>}
        </>
      )}
      {withRemove && <p><button type="button" className="btn small" onClick={() => removeGauge(id)}>Remove from My gauges<span className="sr">: {stationTitle(s)}</span></button></p>}
    </li>
  );
}
