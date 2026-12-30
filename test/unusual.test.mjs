import { test } from "node:test";
import assert from "node:assert/strict";
import { unusual } from "../src/lib/unusual.ts";

const NOW = Date.parse("2026-12-23T18:00:00Z"), DAY = 86400e3;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const THR = [2, 3, 4];
const observed = (over = {}, n = 60) => Array.from({ length: n }, (_, i) => iso(NOW - (n - i) * DAY)).map((date) => ({ date, m: over[date] ?? 1 }));
const HIST = {
  from: "2000-10-01", to: "2026-12-10", n: 9500, p50: 800,
  top: [["2000-11-02", 5500], ["2020-02-16", 5000], ["2007-07-21", 4800], ["2024-01-04", 4500], ["2012-12-24", 4200], ["2015-12-26", 4100]],
  since: [["2026-12-10", 1000], ["2026-11-15", 1500], ["2024-01-04", 4500], ["2020-02-16", 5000], ["2000-11-02", 5500]],
  gaps: [], usual: Array.from({ length: 24 }, () => [500, 1900]),
  days: Array.from({ length: 24 }, (_, i) => 2 * (i + 1)), season: [2026, 71, 3, 1, 0],
};
const say = (over = {}, now = NOW) => {
  const u = unusual({ hist: HIST, thr: THR, observed: observed(), readings: [], level: 1, forecast: [], ...over }, now);
  return u && u.facts.map((f) => f.text);
};
const hist = (o) => ({ ...HIST, ...o });
const has = (l, re) => l.some((t) => re.test(t));

test("an ordinary day: the usual range, the season and the record, and no claim", () => {
  assert.deepEqual(say(), [
    "Usual for late December: 0.50–1.90 m",
    "3 days at Raised or above since 1 October (usually 11 by now), 1 at High or above",
    "Highest in records since 2000: 5.50 m, November 2000",
  ]);
});

test("since and rank for the level now", () => {
  const l = say({ level: 4.7 });
  assert.equal(l[0], "Highest since February 2020");
  assert.equal(l[1], "4th highest peak in records since 2000");
  assert.ok(has(l, /^Above the usual range for late December/));
});

test("a tie counts against the claim, to a centimetre", () => {
  assert.equal(say({ level: 4.5 })[0], "Highest since January 2024");
  assert.equal(say({ level: 4.505 })[0], "Highest since January 2024");
  assert.equal(say({ level: 4.52 })[0], "Highest since February 2020");
  assert.equal(say({ level: 4.5 })[1], "5th highest peak in records since 2000");
});

test("highest of all names the start of the record; far above it is a doubtful reading", () => {
  const l = say({ level: 5.8 });
  assert.equal(l[0], "Highest in records since 2000");
  assert.ok(!has(l, /^1st|Highest peak|5\.50 m/));
  assert.equal(say({ level: 9 }), null);
});

test("a peak that has passed is dated, and is not held against itself", () => {
  const l = say({ level: 3.1, observed: observed({ "2026-12-20": 4.7, "2026-12-21": 4.4 }) });
  assert.equal(l[0], "4.70 m on 20 December: highest since February 2020");
  assert.equal(l[1], "4th highest peak in records since 2000");
  const h = hist({ to: "2026-12-21", season: [2026, 82, 3, 1, 0], top: [HIST.top[0], HIST.top[1], HIST.top[2], ["2026-12-20", 4700], ...HIST.top.slice(3)], since: [["2026-12-21", 4400], ["2026-12-20", 4700], ["2020-02-16", 5000], ["2000-11-02", 5500]] });
  assert.deepEqual(say({ hist: h, level: 3.1, observed: observed({ "2026-12-20": 4.7, "2026-12-21": 4.4 }) }).slice(0, 2), l.slice(0, 2));
});

test("a peak newer than the summary is part of the record", () => {
  const o = observed({ "2026-12-12": 4.9 });
  assert.ok(!has(say({ level: 4.7, observed: o }), /since (February|December)/));
  assert.ok(has(say({ level: 4.7, observed: o }), /^4\.70 m|5th highest peak/));
  const h = hist({ to: "2026-10-30", season: [2026, 30, 0, 0, 0] });
  assert.equal(say({ hist: h, level: 4.7, observed: observed({ "2026-11-10": 4.8 }) })[0], "Highest since 10 November");
});

test("a summary too old for the page's daily peaks says nothing of since, rank or season", () => {
  const l = say({ hist: hist({ to: "2026-05-01", season: [2025, 210, 9, 0, 0] }), level: 4.7 });
  assert.ok(!has(l, /ighest since|highest peak|since 1 October/));
  assert.ok(has(l, /^Above the usual range/));
});

test("gaps: worded as our records, then nothing", () => {
  assert.equal(say({ level: 4.7, hist: hist({ gaps: [["2022-01-01", "2022-06-30"]] }) })[0], "Highest in our records since February 2020");
  assert.ok(!has(say({ level: 4.7, hist: hist({ gaps: [["2021-01-01", "2023-06-30"]] }) }), /ighest .*since February 2020/));
  assert.equal(say({ level: 4.7, hist: hist({ gaps: [["2003-01-01", "2004-06-30"]] }) })[0], "Highest since February 2020");
});

test("a short record: since, but no rank and no 'highest in records'", () => {
  const h = hist({ from: "2024-02-04", usual: undefined, days: undefined, top: [["2024-12-07", 4600], ["2025-11-15", 4000]], since: [["2026-12-10", 1000], ["2025-11-15", 4000], ["2024-12-07", 4600]] });
  const l = say({ hist: h, level: 4.2 });
  assert.equal(l[0], "Highest since December 2024");
  assert.ok(!has(l, /peak in records|Usual/));
  assert.ok(has(l, /^Highest in records since 2024: 4\.60 m, December 2024$/));
  assert.ok(!has(say({ hist: h, level: 4.8 }), /ighest/));
});

test("a poor record: since where the gaps allow, no rank, and the highest is of our records", () => {
  const l = say({ hist: hist({ poor: 1 }), level: 4.7 });
  assert.equal(l[0], "Highest since February 2020");
  assert.ok(!has(l, /highest peak/));
  assert.ok(has(l, /^Highest in our records since 2000: 5\.50 m/));
});

test("a doubtful high reading counts against a claim, never for one", () => {
  const h = hist({ top: [["2000-11-02", 5500, 1], ...HIST.top.slice(1)] });
  const l = say({ hist: h, level: 5.2 });
  assert.equal(l[0], "Highest since November 2000");
  assert.ok(!has(l, /highest peak|in records since/));
  assert.equal(say({ hist: h, level: 4.7 })[0], "Highest since February 2020");
});

test("a day the summary has dropped as faulty stays dropped", () => {
  assert.ok(!has(say({ observed: observed({ "2026-12-18": 4.7 }), hist: hist({ to: "2026-12-20", season: [2026, 80, 3, 1, 0], since: [["2026-12-20", 1000], ...HIST.since.slice(1)] }) }), /4\.70/));
});

test("nothing is claimed below Raised and inside the usual range", () => {
  assert.ok(!has(say({ level: 1.8 }), /^Highest since/));
  assert.equal(say({ level: 1.95 })[0], "Highest since January 2024");
});

test("one bad reading makes no record", () => {
  const t = (h) => NOW - h * 3600e3;
  const readings = [{ t: t(4), m: 1 }, { t: t(3), m: 4.9 }, { t: t(2), m: 1 }, { t: t(1), m: 1 }];
  assert.ok(!has(say({ readings }), /ighest since/));
});

test("the forecast: only its likely value, over a year, with its range", () => {
  const f = (m, lo, hi) => [{ when: "Fri", m, lo, hi }];
  assert.ok(has(say({ forecast: f(4.7, 4.2, 5.2) }), /^Forecast Fri: likely 4\.70 m \(4\.20–5\.20 m\), which would be the highest since February 2020$/));
  assert.ok(!has(say({ forecast: f(2.9, 2.2, 5.2) }), /Forecast/));
  assert.ok(!has(say({ level: 4.8, forecast: f(4.7, 4.2, 5.2) }), /Forecast/));
});

test("the season: not when too few days are held, and a new water year starts at none", () => {
  assert.ok(!has(say({ hist: hist({ season: [2026, 40, 3, 1, 0] }) }), /1 October/));
  const now = Date.parse("2026-10-20T12:00:00Z");
  const o = Array.from({ length: 40 }, (_, i) => ({ date: iso(now - (40 - i) * DAY), m: i === 30 ? 2.5 : 1 }));
  assert.ok(has(say({ hist: hist({ to: "2026-09-15", season: [2025, 350, 30, 9, 0] }), observed: o }, now), /^1 day at Raised or above since 1 October \(usually 3 by now\)$/));
});

test("no level, no block; the strip holds everything it draws", () => {
  assert.equal(unusual({ hist: HIST, thr: THR, observed: [], readings: [], level: null, forecast: [] }, NOW), null);
  for (const level of [0.1, 1, 5.8]) {
    const { strip } = unusual({ hist: HIST, thr: THR, observed: observed(), readings: [], level, forecast: [] }, NOW);
    for (const v of [strip.now, ...strip.usual, ...strip.marks.map((m) => m.at)]) assert.ok(v >= 0 && v <= 1);
  }
});
