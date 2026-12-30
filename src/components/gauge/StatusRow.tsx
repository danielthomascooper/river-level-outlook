import { ArrowIcon } from "@/components/gauge/Mark";
import { ABOVE, CONTROLLED, controlledM, MAY } from "@/lib/controlled.mjs";
import { BAND_NAMES, whenText, type Band, type GaugeState } from "@/lib/gaugestate";
import { highLine, type High } from "@/lib/answer";
import type { Trend } from "@/lib/when";

export default function StatusRow({ id, st, level, time, trend, high = null, now }: {
  id: number;
  st: GaugeState | null | undefined;
  level: { m: number; band: Band | null; live?: boolean } | null;
  time: string | null;
  trend: Trend | null;
  high?: High | null;
  now: number | null;
}) {
  // The state's band can be the last 24 hours' highest, which the river may since have left, so the reading wins.
  const lv = level && level.band !== null ? level.band : null;
  const band = lv ?? (st && st.now !== null ? st.now : null);
  const top = controlledM(id), above = top !== null && (level ? level.m > top : st?.now === 3);
  const known = top !== null && (!!level || (!!st && st.now !== null));
  let to = st ? (st.up ? st.up : st.fall) : null;
  if (st && lv !== null && to !== null && (st.up ? lv >= to : lv <= to)) to = null;
  if (above) to = null;
  const when = st && to !== null ? whenText(st, now) : "";
  const row = (
    <div className="gv-now">
      {known && <span className={`lvchip c${above ? 3 : 0}`}>{above ? ABOVE : CONTROLLED}</span>}
      {top === null && band !== null && <span className={`lvchip c${band}`}>{BAND_NAMES[band]}</span>}
      {level && (
        <span className="nw-lv">
          <span className="nw-m">{level.m.toFixed(2)} m</span>
          {time && <span className="nw-t"><span className="sr">at </span>{time}</span>}
        </span>
      )}
      {st && to !== null ? (
        <span className="nw-to">
          <ArrowIcon size={22} down={!st.up} band={to} />
          {top === null && <span className="sr">{st.up ? "rising to" : "falling to"} </span>}
          <span className={`lw${to}`}>{top !== null ? MAY : `${BAND_NAMES[to]} ${when}`.trim()}</span>
        </span>
      ) : trend && level && (
        <svg className={`nw-tr ${trend}`} viewBox="0 0 24 24" width="24" height="24" role="img" aria-label={trend}>
          <path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </div>
  );
  if (!high) return row;
  return <>{row}<p className="nw-hi">{highLine(high).parts.map((p, i) => typeof p === "string" ? <span key={i} className={p.startsWith("(") ? "nw-rg" : undefined}>{p}</span> : "s" in p ? <b key={i}>{p.s}</b> : null)}</p></>;
}
