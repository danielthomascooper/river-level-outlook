// Writes the derived data files (git-ignored) from the committed ones, before every build.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gaugeCodes, NONE } from "../src/lib/mapcode.mjs";
import { riversIndex } from "./rivers-index.mjs";

const V1 = path.join(process.cwd(), "public", "data", "v1");
const read = (f) => JSON.parse(readFileSync(path.join(V1, f), "utf8"));

const has = (f) => existsSync(path.join(V1, f));
if (!has("stations.json") || !has("forecast.json") || !has("latest.json")) {
  console.log("build-data: no published data, nothing written");
  process.exit(0);
}
const { stations, issue, schema } = read("stations.json");
const forecast = read("forecast.json").stations;
const latest = read("latest.json");

if (!has("detail.json")) console.log("build-data: no detail.json, station files left as they are");
else {
  const detail = read("detail.json");
  if (detail.issue !== issue) {
    console.error(`build-data: detail.json is for ${detail.issue} but stations.json is for ${issue}`);
    process.exit(1);
  }
  const dir = path.join(V1, "stations");
  mkdirSync(dir, { recursive: true });
  const keep = new Set(stations.map((s) => `${s.id}.json`));
  for (const f of readdirSync(dir)) if (!keep.has(f)) rmSync(path.join(dir, f));
  for (const s of stations) {
    const vals = detail.observed[String(s.id)] ?? [];
    const observed = [];
    vals.forEach((v, i) => { if (v !== null && v !== undefined) observed.push({ date: detail.dates[i], level_max_m: v }); });
    writeFileSync(path.join(dir, `${s.id}.json`), JSON.stringify({
      schema, issue, station: s, forecast: forecast[String(s.id)] ?? null,
      observed: observed.slice(-60), track_record: detail.track[String(s.id)] ?? null,
    }));
  }
  console.log(`build-data: wrote ${stations.length} station files for issue ${issue}`);
}

const days = latest.lead_days.map((d) => d.date);
const gauges = stations.filter((s) => s.lat !== null && s.lon !== null).map((s) => {
  const f = s.status === "forecast" ? forecast[String(s.id)] : undefined;
  const codes = gaugeCodes(s, f, latest.lead_days);
  if (!f) return { id: s.id, n: s.name, r: s.river, lat: s.lat, lon: s.lon, s: codes, w: NONE, h: 1 };
  return { id: s.id, n: s.name, r: s.river, lat: s.lat, lon: s.lon, s: codes, w: Math.max(...codes.slice(1)) };
});
writeFileSync(path.join(V1, "map.json"), JSON.stringify({ schema: "v1", issue, observed_to: latest.observed_to, days, gauges }));
console.log(`build-data: wrote map.json, ${gauges.length} gauges`);

const netFile = path.join(process.cwd(), "public", "geo", "gauge_net.json");
if (existsSync(netFile)) {
  const placesFile = path.join(process.cwd(), "public", "geo", "places.json");
  const places = existsSync(placesFile) ? JSON.parse(readFileSync(placesFile, "utf8")) : [];
  // Kept apart from gauge_net.json because the forecast model's inputs are built from that file.
  const moreFile = path.join(process.cwd(), "public", "geo", "gauge_net_more.json");
  const net = { ...JSON.parse(readFileSync(netFile, "utf8")).gauges, ...(existsSync(moreFile) ? JSON.parse(readFileSync(moreFile, "utf8")).gauges : {}) };
  const { rivers, notes } = riversIndex(stations, net, places);
  writeFileSync(path.join(V1, "rivers_index.json"), JSON.stringify({
    schema: "v1", issue,
    rivers: rivers.map((r) => ({ id: r.id, name: r.name, label: r.label, g: r.g, bbox: r.bbox, est: r.est, ...(r.est ? { o: r.o } : {}) })),
  }));
  console.log(`build-data: wrote rivers_index.json, ${notes.groups} rivers: ${notes.ordered} in channel order (${notes.ordered_gauges} gauges), ` +
    `${notes.unordered} with no order claimed (${notes.unordered_gauges} gauges)`);
}
