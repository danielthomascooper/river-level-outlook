"use client";
import { NotGiven } from "@/components/Chance";
import { useLiveLeads } from "@/components/RelDay";
import { fmtDay, fmtP, fmtM } from "@/lib/format";
import { chanceAbove, placeInRange } from "@/lib/levels";
import type { Height } from "@/lib/mine";
import type { LeadForecast } from "@/lib/types";

export const LEVELS_NOTE = "Rough guide worked out from the forecast range. Your own levels have not been tested the way Raised, High and Very high have. Heights are this gauge’s own scale, as on this page.";

export function govNote(off: number | null | undefined): string | null {
  if (off === null || off === undefined || !Number.isFinite(off) || off === 0) return null;
  return `This site’s heights for this gauge are ${Math.abs(off).toFixed(2)} m ${off > 0 ? "lower" : "higher"} than the GOV.UK page shows.`;
}

export default function LevelsTable({ levels, leads, noChances, held, onEdit, onRemove }: {
  levels: Height[]; leads: LeadForecast[]; noChances: boolean; held: boolean; onEdit?: (l: Height) => void; onRemove?: (l: Height) => void;
}) {
  const live = useLiveLeads(leads);
  const days = held ? [] : live;
  return (
    <div className="tablescroll">
      <table className="mylevels">
        <thead>
          <tr>
            <th scope="col">Level</th><th scope="col">Name</th>
            {days.map((l) => <th key={l.lead} scope="col">{fmtDay(l.date)}</th>)}
            {onRemove && <th scope="col"><span className="sr">Change</span></th>}
          </tr>
        </thead>
        <tbody>
          {levels.map((lv, i) => (
            <tr key={i}>
              <th scope="row" className="num">{fmtM(lv.m)}</th>
              <td>{lv.note || <span className="sub">–</span>}</td>
              {days.map((l) => {
                const c = noChances ? placeInRange(l.quantiles_m, lv.m) : (() => { const p = chanceAbove(l.quantiles_m, lv.m); if (p === null) return null; const t = fmtP(p); return t.startsWith("<") ? "under 5%" : t.startsWith(">") ? "over 95%" : `about ${t}`; })();
                return <td key={l.lead}>{c ?? <NotGiven />}</td>;
              })}
              {onRemove && (
                <td className="acts">
                  {onEdit && <button type="button" className="btn small" onClick={() => onEdit(lv)}>Edit<span className="sr"> level {fmtM(lv.m)}</span></button>}
                  <button type="button" className="btn small" onClick={() => onRemove(lv)}>Remove<span className="sr"> level {fmtM(lv.m)}</span></button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
