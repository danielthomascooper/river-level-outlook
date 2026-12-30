// Environment Agency flood messages in force. When the list is missing or stale the page shows nothing; it never
// says there is no warning.

export const FLOODS_URL = "https://environment.data.gov.uk/flood-monitoring/id/floods?min-severity=3&_limit=2000";
export const officialPage = (code: string) => `https://check-for-flooding.service.gov.uk/target-area/${encodeURIComponent(code)}`;

const MIN = 60e3;
export const REUSE_MS = 5 * MIN;
export const STALE_MS = 30 * MIN;

export type Severity = 1 | 2 | 3;
export const SEVERITY_NAMES: Record<Severity, string> = { 1: "severe flood warning", 2: "flood warning", 3: "flood alert" };
export const officialName = (s: Severity) => `Environment Agency ${SEVERITY_NAMES[s]}`;

export interface Message {
  code: string;
  sev: Severity;
  name: string;
  since: string | null;     // UK clock time, as the Agency writes it
  updated: string | null;
}
export interface Feed { at: number; msgs: Message[] }
export interface AreaLinks { gauges: number[]; areas: Record<string, number[]> }

const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const time = (v: unknown) => (typeof v === "string" && TIME.test(v) ? v : null);

export function parseFloods(j: unknown): Message[] | null {
  const items = (j as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return null;
  const out = new Map<string, Message>();
  for (const it of items as Record<string, unknown>[]) {
    const code = it?.floodAreaID ?? (it?.floodArea as { notation?: unknown } | undefined)?.notation, sev = it?.severityLevel, name = it?.description;
    if (typeof code !== "string" || typeof name !== "string" || !name.trim() || (sev !== 1 && sev !== 2 && sev !== 3)) continue;
    const m: Message = { code, sev, name: name.trim(), since: time(it.timeSeverityChanged), updated: time(it.timeMessageChanged) };
    const had = out.get(code);
    if (!had || m.sev < had.sev) out.set(code, m);
  }
  return [...out.values()];
}

export const fresh = (at: number | null | undefined, now: number | null): boolean =>
  typeof at === "number" && now !== null && now - at <= STALE_MS && at - now <= REUSE_MS;

export function byGauge(msgs: Message[], links: AreaLinks): Map<number, Message[]> {
  const out = new Map<number, Message[]>();
  for (const m of msgs) {
    for (const i of Object.hasOwn(links.areas, m.code) ? links.areas[m.code] : []) {
      const id = links.gauges[i];
      if (id === undefined) continue;
      const had = out.get(id);
      if (had) had.push(m); else out.set(id, [m]);
    }
  }
  for (const v of out.values()) v.sort((a, b) => a.sev - b.sev || (b.since ?? "").localeCompare(a.since ?? "") || a.name.localeCompare(b.name));
  return out;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const clockText = (t: string) => `${t.slice(11, 16)}, ${Number(t.slice(8, 10))} ${MONTHS[Number(t.slice(5, 7)) - 1]}`;
export function sinceText(m: Message): string {
  const upd = m.updated && (!m.since || m.updated.slice(0, 16) > m.since.slice(0, 16)) ? `pdated ${clockText(m.updated)}` : "";
  return m.since ? `In force since ${clockText(m.since)}${upd ? ` · u${upd}` : ""}` : upd ? `U${upd}` : "";
}

export const BADGE_H = 16;
export const badgeWidth = (s: Severity) => ({ 3: 12, 2: 16.5, 1: 21 })[s];
export function badgePaths(s: Severity): { body: string; marks: string } {
  const w = badgeWidth(s), l = 0.9, r = w - 0.9, t = 0.9, b = 12.3, n = 4 - s, step = 4.5, x0 = w / 2 - ((n - 1) * step) / 2;
  const body = `M${l + 2.6},${t}H${r - 2.6}Q${r},${t} ${r},${t + 2.6}V${b - 2}L${r},${BADGE_H - 0.6}L${r - 4.4},${b}H${l + 2.6}Q${l},${b} ${l},${b - 2.6}V${t + 2.6}Q${l},${t} ${l + 2.6},${t}Z`;
  const marks = Array.from({ length: n }, (_, i) => { const x = x0 + i * step; return `M${x - 1.25},2.6h2.5l-.45,5.2h-1.6ZM${x - 1},8.9h2v2h-2Z`; }).join("");
  return { body, marks };
}
