import { OfficialMark } from "@/components/official";
import { CONTROLLED_TO, controlledM } from "@/lib/controlled.mjs";
import { fmtDate, fmtM, OFFICIAL_ROWS } from "@/lib/format";
import type { Official, Station, ThresholdKey } from "@/lib/types";

export interface LevelRow { name: string; m: number; note?: string; sub?: string; now?: boolean; band?: number; official?: boolean }
type Thresholds = { key: ThresholdKey; label: string; days_per_year: number }[];
const BAND_OF: Record<string, number> = { q90: 1, q95: 2, q99: 3 };

export function levelRows(s: Station, thresholds: Thresholds, official: Official | null, now: { name: string; m: number } | null): LevelRow[] {
  const thr = s.thresholds_m ?? ({ q90: null, q95: null, q99: null } as Record<ThresholdKey, number | null>);
  const rows: LevelRow[] = [];
  if (s.record_m !== null) rows.push({ name: "Record", m: s.record_m, note: fmtDate(s.record_date) });
  const top = controlledM(s.id);
  if (top !== null) rows.push({ name: CONTROLLED_TO, m: top, band: 3 });
  else for (const t of thresholds) {
    const m = thr[t.key];
    if (m !== null && m !== undefined) rows.push({ name: t.label, m, band: BAND_OF[t.key], note: `about ${t.days_per_year} days a year`,
      sub: s.provisional ? "provisional" : s.recent_days_per_year ? `${s.recent_days_per_year[t.key]} a year in 2015 to 2025` : undefined });
  }
  for (const r of OFFICIAL_ROWS) {
    const m = official?.[r.k], name = r.label.replace(/^EA: /, "");
    if (m !== undefined) rows.push({ name: name[0].toUpperCase() + name.slice(1), m, official: true });
  }
  if (now) rows.push({ ...now, now: true });
  return rows.sort((a, b) => b.m - a.m);
}

export function LevelsTable({ rows }: { rows: LevelRow[] }) {
  return (
    <table className="glv">
      <colgroup><col className="c1" /><col className="c2" /><col className="c3" /></colgroup>
      <tbody>
        {rows.map((r) => (
          <tr key={r.name} className={r.now ? "now" : undefined}>
            <th scope="row">{r.band && <i className={`lsw lsw${r.band}`} aria-hidden="true" />}{r.name}{r.official && <span className="off"> (official)</span>}</th>
            <td className="num">{fmtM(r.m)}</td>
            <td className="lnote">{r.note}{r.sub && <span className="sub"> ({r.sub})</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function NearbyList({ near, mark, onPick }: {
  near: { id: number; title: string; km: number }[];
  mark: (id: number) => React.ReactNode;
  onPick?: (id: number) => void;
}) {
  return (
    <ul className="gnear">
      {near.map((n) => (
        <li key={n.id}><a href={`/station/${n.id}`} onClick={onPick && ((e) => {
          if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault(); onPick(n.id);
        })}>{mark(n.id)}<span className="nm">{n.title}</span><OfficialMark id={n.id} /><span className="km">{n.km} km</span></a></li>
      ))}
    </ul>
  );
}
