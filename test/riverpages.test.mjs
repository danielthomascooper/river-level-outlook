import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { riversIndex } from "../scripts/rivers-index.mjs";
import { joining, orderedOf, riverEntries, slugOf, travelTimes } from "../src/lib/riverpages.ts";
import { riverDescription, riverHeading, riverTitle } from "../src/lib/seo.ts";
import { axisDays, dailyStrip, hourlyStrip, stripText } from "../src/lib/strip.ts";

const read = (f) => JSON.parse(readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8"));
const stations = read("data/v1/stations.json").stations;
const net = { ...read("geo/gauge_net.json").gauges, ...read("geo/gauge_net_more.json").gauges };
const S = new Map(stations.map((s) => [s.id, s]));
const { rivers } = riversIndex(stations, net, read("geo/places.json"));
const entries = riverEntries(rivers);
const pages = entries.filter((e) => e.slug);
const page = (slug) => pages.find((p) => p.slug === slug);
const names = (p) => p.g.map((id) => S.get(id).name);

test("slugs", () => {
  assert.equal(slugOf("Avon Bristol"), "avon-bristol");
  assert.equal(slugOf("St. Neot's Brook"), "st-neots-brook");
  assert.equal(slugOf("Afon Élái (Fach)"), "afon-elai-fach");
  assert.equal(new Set(pages.map((p) => p.slug)).size, pages.length);
  for (const p of pages) assert.match(p.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
});

test("every gauge of a named river is on exactly one river, and every river of two or more has a page", () => {
  const all = entries.flatMap((e) => e.g);
  assert.equal(new Set(all).size, all.length);
  assert.deepEqual([...all].sort((a, b) => a - b), rivers.flatMap((r) => r.g).sort((a, b) => a - b));
  for (const e of entries) assert.equal(!!e.slug, e.g.length > 1);
});

test("rivers of one name have pages, headings and titles of their own", () => {
  for (const s of ["avon-bristol", "avon-warwickshire", "avon-hampshire", "derwent-cumbria", "derwent-derbyshire", "derwent-yorkshire",
    "derwent-county-durham", "stour-dorset", "stour-suffolk", "stour-warwickshire", "stour-worcestershire", "ouse-sussex", "ouse-yorkshire", "wye-herefordshire"]) assert.ok(page(s), s);
  assert.ok(!page("avon") && !page("derwent") && !page("stour"));
  const heads = pages.map((p) => riverHeading(p.name, p.place, p.g.map((id) => S.get(id))));
  assert.deepEqual(heads.filter((h, i) => heads.indexOf(h) !== i), []);
  for (const p of pages) if (entries.filter((e) => e.name === p.name).length > 1) assert.ok(p.place, p.label);
});

test("the Bristol and Hampshire Avons are two rivers", () => {
  assert.equal(names(page("avon-bristol"))[0], "Great Somerford");
  assert.deepEqual(names(page("avon-hampshire")), ["Pewsey", "Amesbury", "Salisbury Harnham Bridge", "Downton Iron Bridge", "East Mills Flume", "Knapp Mill"]);
  assert.equal(page("avon-bristol").map, null);
  assert.deepEqual(names(page("ver")), ["Markyate", "Redbourn", "Hansteads"]);
});

test("a corrected group keeps a gauge the lists do not know, without a place in the order", () => {
  const g = rivers.find((r) => r.g.includes(43005));
  const more = rivers.map((r) => (r === g ? { ...r, g: [...r.g, 999] } : r));
  const e = riverEntries(more).find((r) => r.g.includes(999));
  assert.equal(e.g.at(-1), 999);
  assert.equal(orderedOf(e), e.g.length - 1);
});

test("order: a gauge comes after every gauge of its river that its water has passed", () => {
  for (const p of pages) {
    const at = new Map(p.g.slice(0, orderedOf(p)).map((id, i) => [id, i]));
    for (const id of at.keys()) {
      if (id === 13014093283) continue;                 // Pewsey, whose pointer leads to the wrong Avon
      const seen = new Set();
      for (let d = net[id]?.[0]; d && !seen.has(d); d = net[d]?.[0]) {
        seen.add(d);
        if (at.has(d)) assert.ok(at.get(d) > at.get(id), `${p.slug}: ${S.get(id).name} before ${S.get(d).name}`);
      }
    }
  }
  const sev = names(page("severn"));
  const want = ["Llanidloes", "Newtown", "Welsh Bridge", "Bridgnorth", "Bewdley", "Worcester", "Haw Bridge", "Minsterworth"];
  assert.deepEqual(sev.filter((n) => want.includes(n)), want);
});

test("travel times: known, positive and plausible only", () => {
  const p = (u, d, km, lag) => ({ properties: { u, d, km, lag } });
  const t = travelTimes([p(1, 2, 20, 4), p(2, 3, 20, 0), p(3, 4, 20, -3), p(4, 5, 20, null), p(5, 6, 15, 24), p(6, 7, 22, 1)]);
  assert.deepEqual([...t], [["1>2", 4]]);
});

test("rivers that join: the lowest gauge of each, above the first gauge below the confluence", () => {
  const j = joining(page("severn"), entries, net);
  const above = (n) => (j.get(page("severn").g.find((id) => S.get(id).name === n)) ?? []).map((id) => S.get(id).river);
  assert.ok(above("Crew Green").includes("Vyrnwy"));
  assert.ok(above("Haw Bridge").includes("Avon"));
  for (const ids of j.values()) for (const id of ids) assert.ok(!page("severn").g.includes(id));
});

test("titles", () => {
  assert.equal(riverTitle("River Severn", 22, true), "River Severn levels: 22 gauges from source to mouth");
  assert.equal(riverTitle("River Idle", 2, false), "River Idle levels: 2 gauges");
  const d = riverDescription("River Severn", ["A", "B", "C", "D", "E", "F", "G"], true);
  assert.equal(d, "River Severn: river levels now and over the next 72 hours at 7 gauges from source to mouth: A, B, C … F, G.");
  assert.equal(riverHeading("Rothley Brook", null, [{ river: "Rothley Brook", ea_river: "Rothley Brook" }]), "Rothley Brook");
});

const T0 = Date.parse("2026-12-23T16:00:00Z");
const file = (m, over = {}) => ({
  schema: "1.1", id: 1, issue: "2026-12-23T15:00Z", made: "2026-12-23T15:50Z", held: 0, why: null, thr: [1000, 2000, 3000], now: 500,
  obs: { t0: "2026-12-23T14:00Z", l: [500, 500] }, fc: { t0: "2026-12-23T16:00Z", rain_h: 65, m, lo50: m, hi50: m, lo90: m, hi90: m }, ...over,
});

test("the strip in words", () => {
  const say = (m) => stripText(hourlyStrip(file(m), T0, T0), T0);
  assert.equal(say([500, 500, 500]), "Normal to Wed 19:00");
  assert.equal(say([500, 1100, 2100, 1100, 500]), "Raised from Wed 17:00 to 20:00, High from Wed 18:00 to 19:00");
  assert.equal(say([500, 1100, 2100, 3100, 500]), "Raised from Wed 17:00 to 20:00, Very high from Wed 19:00 to 20:00");
  assert.equal(say([1100, 1100, 500]), "Raised until Wed 18:00");
  assert.equal(say([500, 2100, 2100]), "High from Wed 17:00");
  assert.equal(say([2100, 2100]), "High to Wed 18:00");
});

test("the highest point is marked only for a rise with its top inside the strip", () => {
  const top = (m) => hourlyStrip(file(m), T0, T0).high;
  assert.deepEqual(top([500, 600, 520]), { t: T0 + 3600e3, m: 0.6 });
  assert.equal(top([500, 520, 510]), null);
  assert.equal(top([500, 600, 700]), null);
  assert.equal(top([700, 600, 500]), null);
});

test("no hourly strip: held, too old, or no file; the days take over", () => {
  assert.equal(hourlyStrip(null, T0, T0), null);
  assert.equal(hourlyStrip(file([500], { held: 1 }), T0, T0), null);
  assert.equal(hourlyStrip(file([500, 500]), T0 + 40 * 3600e3, T0 + 40 * 3600e3), null);
  const days = [["2026-12-22", 1, 0], ["2026-12-23", 1.2, 1], ["2026-12-24", 0.9, 0]];
  const s = dailyStrip(days, T0, T0);
  assert.deepEqual(s.segs.map((x) => x.b), [1, 0]);
  assert.equal(s.segs[0].from, T0);
  assert.equal(stripText(s, T0), "Highest: Today Raised, Thu Normal");
  assert.equal(dailyStrip([], T0, T0), null);
});

test("the axis breaks at local midnight", () => {
  const d = axisDays(T0, T0 + 72 * 3600e3);
  assert.deepEqual(d.map((x) => x.date), ["2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26"]);
  assert.equal(d[0].to, Date.parse("2026-12-24T00:00Z"));
  assert.equal(axisDays(Date.parse("2026-07-01T12:00Z"), Date.parse("2026-07-02T12:00Z"))[0].to, Date.parse("2026-07-01T23:00Z"));
});
