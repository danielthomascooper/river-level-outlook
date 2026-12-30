import type { RiverGroup } from "./mapview.ts";

export interface RiverEntry extends RiverGroup {
  slug: string | null;
  place: string | null;
  map: string | null;
  was: string[];
}

// Hand corrections: the index joins the two Avons that rise near Devizes and splits the Ver, the Waveney and the
// Kent Eden.
const FIXED: { name: string; g: number[] }[] = [
  { name: "Avon", g: [53008, 13571837641, 14268154299, 53018, 13654177784, 12932433774, 11547297860, 13350767264] },
  { name: "Avon", g: [13014093283, 43005, 13700648417, 11487124984, 14079677026, 43021] },
  { name: "Ver", g: [13886908240, 39125, 39014] },
  { name: "Waveney", g: [34010, 11062281817, 13662719305] },
  { name: "Eden", g: [11063042524, 12941495069, 11110133145] },
];

const PLACES: Record<number, string> = {
  43018: "Dorset", 13497037185: "Herefordshire", 11376657145: "Warwickshire", 10003205188: "Hertfordshire", 13006102819: "Surrey",
  13324235481: "Warwickshire", 53018: "Bristol", 43005: "Hampshire", 11447268689: "Somerset", 37010: "Essex",
  13520443908: "Farnborough", 13488940932: "Wiltshire", 71004: "Lancashire", 27079: "West Yorkshire", 22336525813: "Powys",
  11692210872: "Birmingham", 11845285741: "Wiltshire", 37005: "Essex", 12640783763: "West Yorkshire", 13031925585: "Hertfordshire",
  11620858400: "Yorkshire", 28067: "Derbyshire", 11859101789: "Cumbria", 23007: "County Durham", 11481789340: "Dorset",
  55018: "Herefordshire", 13689578033: "Gloucestershire", 28018: "Derbyshire", 13637305851: "North Yorkshire", 11590232745: "Hampshire",
  13507688096: "North Yorkshire", 22830776891: "Bridgend", 11170504572: "Gloucestershire", 11995975181: "Surrey", 50006: "Devon",
  13367012637: "Sussex", 11340675666: "Yorkshire", 12911110575: "Oxfordshire", 13145715492: "Wiltshire", 28039: "Birmingham",
  10898479404: "East Sussex", 12826804933: "South Yorkshire", 41009: "West Sussex", 11312805816: "Great Glen", 12897261787: "Worcestershire",
  13679054899: "Dorset", 36006: "Suffolk", 12086884891: "Warwickshire", 69027: "Greater Manchester", 12667518399: "West Midlands",
  11989504291: "Northumberland", 11125279786: "Surrey", 44009: "Dorset", 11194218950: "Derbyshire", 21411100513: "Herefordshire",
  10246800004: "Leeds", 76014: "Cumbria", 11063042524: "Kent",
};

export const bare = (name: string) => name.replace(/\s+Trib(utary)?\s+.+$/, "").replace(/\s*\(.*?\)/g, "").replace(/\s+/g, " ").trim();

export const slugOf = (t: string) => t.toLowerCase().normalize("NFKD").replace(/[̀-ͯ'’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const inBrackets = (label: string) => /\(([^()]+)\)$/.exec(label)?.[1] ?? null;

export function riverEntries(rivers: RiverGroup[]): RiverEntry[] {
  const at = new Map<number, RiverGroup>();
  for (const r of rivers) for (const id of r.g) at.set(id, r);
  const fixed = FIXED.map((f) => ({ name: f.name, g: f.g.filter((id) => bare(at.get(id)?.name ?? "") === f.name) })).filter((f) => f.g.length > 1);
  const taken = new Set(fixed.flatMap((f) => f.g));
  const spare = new Map<RiverGroup, number[]>();
  const touched = new Set(fixed.flatMap((f) => f.g.map((id) => at.get(id)!)));
  for (const r of touched) spare.set(r, r.g.filter((id) => !taken.has(id)));

  const groups: (RiverGroup & { map: string | null; was: string[] })[] = rivers.filter((r) => !touched.has(r))
    .map((r) => ({ ...r, name: r.g.length > 1 ? bare(r.name) : r.name, map: r.id, was: [r.id] }));
  for (const f of fixed) {
    const from = [...new Set(f.g.map((id) => at.get(id)!))];
    const extra = from.flatMap((r) => spare.get(r)!.splice(0));
    const g = [...f.g, ...extra], home = from[0];
    const boxes = from.map((r) => r.bbox);
    groups.push({
      ...home, name: f.name, id: `${home.id}-${f.g[0]}`, label: f.name, g, est: extra.length ? 1 : 0, o: f.g.length,
      bbox: [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))],
      map: from.length === 1 && home.g.length === g.length ? home.id : null, was: from.map((r) => r.id),
    });
  }

  const count = new Map<string, number>();
  for (const r of groups) count.set(r.name, (count.get(r.name) ?? 0) + 1);
  const seen = new Set<string>();
  return groups.map((r) => {
    const shared = count.get(r.name)! > 1;
    const place = shared ? r.g.map((id) => PLACES[id]).find(Boolean) ?? inBrackets(r.label) : null;
    const page = r.g.length > 1;
    let slug: string | null = null;
    if (page) {
      const base = slugOf(place ? `${r.name} ${place}` : r.name);
      slug = base;
      for (let k = 2; seen.has(slug); k++) slug = `${base}-${k}`;
      seen.add(slug);
    }
    return { ...r, label: place ? `${r.name} (${place})` : r.label, slug, place };
  }).sort((a, b) => a.label.localeCompare(b.label, "en"));
}

export const riverKey = (r: RiverEntry) => r.slug ?? r.id;
export const findRiver = (entries: RiverEntry[], key: string): RiverEntry | null =>
  entries.find((e) => riverKey(e) === key) ?? entries.filter((e) => e.was.includes(key)).sort((a, b) => b.g.length - a.g.length)[0] ?? null;
// By gauge, never by name: several rivers share one.
export const riverOf = (entries: RiverEntry[], gauge: number): RiverEntry | null => entries.find((e) => e.g.includes(gauge)) ?? null;

export const orderedOf = (r: RiverGroup) => (r.est ? r.o ?? 0 : r.g.length);

export interface Piece { properties: { u: number; d: number; km: number; lag: number | null } }
// km/h. Outside this range the lag between two gauges is a tide, a sluice or two gauges rising in the same rain.
export const SPEED = [0.7, 15];

export function travelTimes(pieces: Piece[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const { properties: { u, d, km, lag } } of pieces) {
    if (lag === null || !(lag > 0) || km / lag < SPEED[0] || km / lag > SPEED[1]) continue;
    out.set(`${u}>${d}`, lag);
  }
  return out;
}

export type Net = Record<string, [number | null, number | null, string | null, number]>;

export function joining(river: RiverGroup, entries: RiverEntry[], net: Net): Map<number, number[]> {
  const on = new Set(river.g.slice(0, orderedOf(river)));
  const whose = new Map<number, RiverEntry>();
  for (const e of entries) for (const id of e.g) whose.set(id, e);
  const best = new Map<RiverEntry, { id: number; to: number; km: number }>();
  for (const [k, [to, km]] of Object.entries(net)) {
    const id = Number(k), e = whose.get(id);
    if (to === null || !on.has(to) || !e || e.g.some((x) => on.has(x)) || e.name === river.name) continue;
    const b = best.get(e);
    if (!b || (km ?? 0) < b.km) best.set(e, { id, to, km: km ?? 0 });
  }
  const out = new Map<number, number[]>();
  for (const { id, to } of [...best.values()].sort((a, b) => b.km - a.km)) (out.get(to) ?? out.set(to, []).get(to)!).push(id);
  return out;
}
