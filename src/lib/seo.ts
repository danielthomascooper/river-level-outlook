import { controlledM } from "./controlled.mjs";
import type { Metadata } from "next";
import type { LeadForecast, Station, ThresholdKey } from "./types.ts";

export const SITE_NAME = "River Level Outlook";

const KIND = /\b(river|afon|nant|ffrwd|ffrwc|brook|beck|burn|stream|rivulet|bourne|water|waters|rife|pill|drain|dyke|dike|ditch|cut|canal|channel|watercourse|gutter|leat|lake|llyn|reservoir|pond|marshes|washlands|ings|levels)\b|^nant|^the /i;
const LAKES = new Set(["Ullswater", "Windermere", "Derwentwater"]);
const FULL_NAME: Record<string, string> = { Worthenbury: "Worthenbury Brook", "River Sour": "River Soar", "River Isis": "River Thames" };

const plain = (t: string) => t.toLowerCase().replace(/\(.*?\)/g, "").replace(/\b(river|afon|the)\b/g, "").replace(/[^a-z0-9]+/g, "");

// The agency can hold two names ("Dean / River Dean"): the one matching our river name wins, else the first.
export function riverLabel(s: Pick<Station, "river" | "ea_river" | "source">): string | null {
  const raw = s.ea_river || s.river;
  if (!raw) return null;
  const parts = raw.split(" / ").map((p) => p
    .replace(/\s*\(.*?\)/g, "")
    .replace(/\s+Trib(utary)?\s+.+$/, "")
    .replace(/\s+/g, " ").trim()).filter((p) => p && !/^Trib\b/.test(p));
  if (!parts.length) return null;
  const single = parts.filter((p) => !/ Or /.test(p));
  const from = single.length ? single : parts;
  const own = s.river ? from.filter((p) => plain(p) === plain(s.river!)) : [];
  const first = own.find((p) => p === s.river) ?? own[0] ?? (from[0].includes(" ") ? from[0] : from.find((p) => p.startsWith("River ")) ?? from[0]);
  const name = from.find((p) => p.startsWith("River ") && plain(p) === plain(first)) ?? first;
  const full = FULL_NAME[name] ?? name;
  if (KIND.test(full) || LAKES.has(full)) return full;
  // Natural Resources Wales leaves "River" off all its rivers, the Environment Agency off a few.
  return !full.includes(" ") || (s.source === "nrw" && !/^(East|West)ern /.test(full)) ? `River ${full}` : full;
}

type Gauge = Pick<Station, "id" | "name" | "river" | "ea_river" | "source" | "status" | "region">;
const hasForecast = (s: Gauge, leads: LeadForecast[]) => s.status !== "held" && leads.length > 0;

export const placeOf = (s: Pick<Station, "name">) => s.name?.split(" / ")[0].replace(/\s+(river\s+)?level$/i, "") || null;

export function gaugeTitle(s: Gauge, leads: LeadForecast[]): string {
  const name = placeOf(s), at = name ? ` at ${name}` : "", river = riverLabel(s);
  return `${river ? `${river} level` : "River level"}${at || (river ? "" : `, gauge ${s.id}`)}${hasForecast(s, leads) ? `: ${leads.length}-day forecast` : ""}`;
}

const list = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} or ${a[a.length - 1]}` : a[0]);

export function gaugeDescription(s: Gauge, leads: LeadForecast[]): string {
  const river = riverLabel(s);
  const place = [placeOf(s) ?? `Gauge ${s.id}`, s.region].filter(Boolean).join(", ");
  const where = river ? `${river} at ${place}` : place;
  const controlled = controlledM(s.id) !== null;
  if (!hasForecast(s, leads)) return `${where}: river level gauge. Recent readings where there are any, ${controlled ? "" : "the heights that count as Raised, High and Very high here, "}and nearby gauges.`;
  const names: [ThresholdKey, string][] = [["q90", "Raised"], ["q95", "High"], ["q99", "Very high"]];
  const given = controlled ? [] : names.filter(([k]) => leads.some((l) => l.usable[k] && l.p[k] !== null)).map(([, n]) => n);
  return `${where}: the current river level and ${given.length ? `the chance of ${list(given)} levels` : "a forecast of the level"} over the next ${leads.length} days.`;
}

export function riverHeading(name: string, place: string | null, gauges: Pick<Station, "river" | "ea_river" | "source">[]): string {
  const n = new Map<string, number>();
  for (const s of gauges) { const l = riverLabel(s); if (l) n.set(l, (n.get(l) ?? 0) + 1); }
  const by = [...n].sort((a, b) => b[1] - a[1]).map(([l]) => l);
  const label = by.find((l) => plain(l) === plain(name)) ?? by[0] ?? name;
  return place ? `${label} (${place})` : label;
}

export const riverTitle = (heading: string, n: number, ordered: boolean): string =>
  `${heading} levels: ${n} gauges${ordered ? " from source to mouth" : ""}`;

export function riverDescription(heading: string, places: string[], ordered: boolean): string {
  const n = places.length, names = n > 6 ? [...places.slice(0, 3), ...places.slice(-2)] : places;
  const list = n > 6 ? `${names.slice(0, 3).join(", ")} … ${names.slice(3).join(", ")}` : names.join(", ");
  return `${heading}: river levels now and over the next 72 hours at ${n} gauges${ordered ? " from source to mouth" : ""}: ${list}.`;
}

export function pageMeta({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  const full = `${title} · ${SITE_NAME}`;
  const images = [{ url: "/og.png", width: 1200, height: 630, alt: "River Level Outlook: river gauges across England and Wales" }];
  return {
    title: { absolute: full }, description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: SITE_NAME, locale: "en_GB", title, description, url: path, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
