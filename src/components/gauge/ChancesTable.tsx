"use client";
import { NOT_GIVEN, NotGiven } from "@/components/Chance";
import { useHourly } from "@/components/gauge/hooks";
import { DayName, useNow } from "@/components/RelDay";
import { hourlyAge } from "@/lib/answer";
import { STALE_H, WINDOWS } from "@/lib/hourly";
import { fmtP, roundP } from "@/lib/format";
import { POSSIBLE } from "@/lib/mapcode.mjs";
import type { LeadForecast } from "@/lib/types";
import { dayEnded, localDateOf, localTime, openWindows } from "@/lib/when";

const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function Cell({ p, given, above = false, faint = false, hue }: { p: number | null; given: boolean; above?: boolean; faint?: boolean; hue: 1 | 2 | 3 }) {
  if (above) return <td className={faint ? "p na" : `p hue${hue} hot`}>Above</td>;
  if (!given || p === null) return <td className={`p ${NOT_GIVEN}`}><NotGiven /></td>;
  return <td className={faint ? "p na" : `p hue${hue}${(roundP(p) ?? 0) >= POSSIBLE ? " hot" : ""}`}>{fmtP(p)}</td>;
}

const ROWS = [
  { k: 3 as const, q: "q99" as const, name: "Very high" },
  { k: 2 as const, q: "q95" as const, name: "High" },
  { k: 1 as const, q: "q90" as const, name: "Raised" },
];

export default function ChancesTable({ id, leads, chances }: { id: number; leads: LeadForecast[]; chances: boolean }) {
  const { files } = useHourly(id);
  const now = useNow();
  const open = leads.filter((l) => !dayEnded(l.date, now));
  const h = files?.gauge ?? null;
  const hp = now !== null && h && hourlyAge(h, now).use && !h.held && h.p ? h : null;
  const usable = Array.isArray(files?.summary?.usable) ? files.summary.usable : [1, 1, 0];
  const faint = !!hp && now !== null && (now - Date.parse(hp.issue)) / 3600e3 > STALE_H;
  const wins = hp && now !== null ? openWindows(WINDOWS, hp.issue, now) : [];
  const daily = chances && open.some((l) => ROWS.some((r) => l.usable[r.q] && l.p[r.q] !== null));
  const hourly = wins.length > 0 && usable.some((u) => u === 1);
  if (!daily && !hourly) return null;
  const days = daily ? open : [];
  const tIssue = hp ? Date.parse(hp.issue) : 0;

  return (
    <section className="gsec" aria-labelledby="ch-h">
      <h2 id="ch-h">Chances</h2>
      <div className="gch-wrap"><table className="gch">
        <caption className="sr">Chance of going above each level: on each forecast day, the day&apos;s highest level; then at any time up to each hour shown</caption>
        <thead>
          <tr className="grp">
            <td />
            {days.length > 0 && <th scope="colgroup" colSpan={days.length}>Day&apos;s highest</th>}
            {hourly && <th scope="colgroup" colSpan={wins.length}>Any time to</th>}
          </tr>
          <tr>
            <td />
            {days.map((l) => <th key={l.date} scope="col"><DayName date={l.date} /></th>)}
            {hourly && wins.map((w) => {
              const t = tIssue + Number(w) * 3600e3, day = localDateOf(t);
              return <th key={w} scope="col">{localTime(t)}{day !== localDateOf(now!) && <span className="sub">{WD[new Date(`${day}T12:00:00Z`).getUTCDay()]}</span>}</th>;
            })}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((r) => (
            <tr key={r.q}>
              <th scope="row"><i className={`lsw lsw${r.k}`} aria-hidden="true" />{r.name}</th>
              {days.map((l) => <Cell key={l.date} p={l.p[r.q]} given={l.usable[r.q]} hue={r.k} />)}
              {hourly && hp && wins.map((w) => {
                const given = usable[r.k - 1] === 1;
                const p = hp.p![w]?.[r.k - 1] ?? null, t = hp.thr[r.k - 1];
                const above = given && p === null && hp.now !== null && t !== null && hp.now >= t;
                return <Cell key={w} p={given ? p : null} given={given} above={above} faint={faint} hue={r.k} />;
              })}
            </tr>
          ))}
        </tbody>
      </table></div>
    </section>
  );
}
