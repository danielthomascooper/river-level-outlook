import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { badgePaths, badgeWidth, byGauge, fresh, FLOODS_URL, officialName, officialPage, parseFloods, REUSE_MS, sinceText, STALE_MS } from "../src/lib/official.ts";
import { aboutShare } from "../src/lib/accuracy.ts";

const json = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), "utf8"));
const REAL = json("./fixtures/floods-2026-12-23.json"), MADE = json("./fixtures/floods-made-up.json"), AREAS = json("../public/official/areas.json");
const MIN = 60e3;

test("a real answer: the alerts and warnings in force, not the one that has ended", () => {
  const ms = parseFloods(REAL);
  assert.equal(REAL.items.length, 5);
  assert.deepEqual(ms.map((m) => [m.code, m.sev]), [["111WATCHXH", 3], ["061WAF29Chertsey", 3], ["065FWC1602", 2], ["054WACDV3C", 3]]);
  const c = ms.find((m) => m.code === "061WAF29Chertsey");
  assert.equal(c.name, "Chertsey Bourne");
  assert.equal(sinceText(c), "In force since 18:42, 19 Dec · updated 17:50, 23 Dec");
  assert.equal(sinceText(ms[0]), "In force since 16:27, 23 Dec");
});

test("all three severities, named as the Agency names them and as its own", () => {
  const ms = parseFloods(MADE);
  assert.deepEqual([...new Set(ms.map((m) => m.sev))].sort(), [1, 2, 3]);
  assert.equal(ms.length, MADE.items.length - 1);
  assert.deepEqual([1, 2, 3].map(officialName), ["Environment Agency severe flood warning", "Environment Agency flood warning", "Environment Agency flood alert"]);
});

test("no messages is an empty list; an answer of another shape is none at all", () => {
  assert.deepEqual(parseFloods({ ...REAL, items: [] }), []);
  for (const j of [null, undefined, "", [], {}, { items: null }, { items: "x" }, { error: "busy" }]) assert.equal(parseFloods(j), null);
});

test("items that cannot be read are left out, and an area counts once, at its most severe", () => {
  const it = MADE.items[0];
  assert.deepEqual(parseFloods({ items: [null, 3, { ...it, severityLevel: "1" }, { ...it, severityLevel: 0 }, { ...it, description: " " }, { ...it, floodAreaID: undefined, floodArea: undefined }] }), []);
  const two = parseFloods({ items: [{ ...it, severityLevel: 3 }, { ...it, severityLevel: 1 }, { ...it, severityLevel: 2 }] });
  assert.deepEqual(two.map((m) => m.sev), [1]);
  assert.equal(parseFloods({ items: [{ ...it, floodAreaID: undefined }] })[0].code, it.floodAreaID);
  const bare = parseFloods({ items: [{ ...it, timeSeverityChanged: "soon", timeMessageChanged: undefined }] })[0];
  assert.equal(sinceText(bare), "");
});

test("a list may be shown for 30 minutes from when it was read, and not before the clock is known", () => {
  const at = Date.parse("2026-12-23T22:00:00Z");
  assert.ok(fresh(at, at) && fresh(at, at + STALE_MS) && fresh(at, at - MIN));
  assert.equal(STALE_MS, 30 * MIN);
  assert.ok(!fresh(at, at + STALE_MS + MIN));
  assert.ok(!fresh(at, at - REUSE_MS - MIN));
  assert.ok(!fresh(at, null) && !fresh(null, at) && !fresh(undefined, at) && !fresh(NaN, at));
});

test("messages go to their area's gauges only, the most severe first; unknown areas go nowhere", () => {
  const m = (code, sev, since = null) => ({ code, sev, name: code, since, updated: null });
  const by = byGauge([m("A", 3, "2026-12-23T10:00:00"), m("B", 1), m("C", 3, "2026-12-23T12:00:00"), m("X", 1), m("constructor", 1)],
    { gauges: [11, 22, 33], areas: { A: [0, 1], B: [1], C: [1, 9] } });
  assert.deepEqual([...by.keys()].sort(), [11, 22]);
  assert.deepEqual(by.get(22).map((x) => x.code), ["B", "C", "A"]);
});

test("the site's areas file: England's river areas, each with gauges, no Welsh gauge; the Chertsey Bourne's own two", () => {
  const st = new Map(json("../public/data/v1/stations.json").stations.map((s) => [s.id, s]));
  assert.ok(Object.keys(AREAS.areas).length > 1000 && AREAS.gauges.length > 1000);
  for (const [code, g] of Object.entries(AREAS.areas)) {
    assert.match(code, /^\d{3}(WAF|FWF)/);
    assert.ok(g.length && g.every((i) => Number.isInteger(AREAS.gauges[i])), code);
  }
  assert.ok(AREAS.gauges.every((id) => st.get(id)?.source !== "nrw"));
  const by = byGauge(parseFloods(REAL), AREAS);
  assert.deepEqual([...by.keys()].map((id) => st.get(id)?.river), ["Chertsey Bourne", "Chertsey Bourne"]);
});

test("addresses: alerts and warnings in force only, and the Agency's page of an area", () => {
  assert.ok(FLOODS_URL.startsWith("https://environment.data.gov.uk/") && FLOODS_URL.includes("min-severity=3"));
  assert.equal(officialPage("061WAF29Chertsey"), "https://check-for-flooding.service.gov.uk/target-area/061WAF29Chertsey");
});

test("the badge: one, two and three marks, wider each time", () => {
  assert.deepEqual([3, 2, 1].map((s) => badgePaths(s).marks.split("M").length - 1), [2, 4, 6]);
  assert.ok(badgeWidth(3) < badgeWidth(2) && badgeWidth(2) < badgeWidth(1));
});

test("a share in plain words", () => {
  assert.deepEqual([0.756, 0.872, 0.21, 0.667, 0.5, 0.93].map(aboutShare), ["about 3 in 4", "almost 9 in 10", "about 2 in 10", "about 2 in 3", "about 1 in 2", "just over 9 in 10"]);
});
