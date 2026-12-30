import { test } from "node:test";
import assert from "node:assert/strict";
import { checkHours, chooseMeasure, despike, feedOf, hourlySeries, liveAfter, mergeSeries, newerReading, parseReadings, parseStations, trendOf } from "../src/lib/live.ts";
import { bandOf } from "../src/lib/answer.ts";

const T = (iso) => Date.parse(iso);
const H = 3600e3, Q = 15 * 60e3;
const OBS = { t0: "2026-12-21T03:00:00Z", l: [1000, 1010, 1020, null, 1040, 1050, 1060, 1240] };
const series = (measure, from, n, f) => Array.from({ length: n }, (_, i) => ({ t: T(from) + i * Q, measure, v: f(i) }));
const ours = (i) => [1.04, 1.04, 1.04, 1.04, 1.05, 1.05, 1.05, 1.05, 1.06, 1.1, 1.2, 1.23, 1.24][i] ?? 1.24 - (i - 12) * 0.002;

test("feed: the newer gauges' reference, the main gauges' page id, none for Welsh gauges", () => {
  assert.deepEqual(feedOf({ source: "ea", ea_ref: "48137", ea_live_url: "https://check-for-flooding.service.gov.uk/station/3161", gov_offset_m: null }), { ref: "48137", rloi: null, offset: 0 });
  assert.deepEqual(feedOf({ ea_live_url: "https://check-for-flooding.service.gov.uk/station/8143" }), { ref: null, rloi: "8143", offset: 0 });
  assert.deepEqual(feedOf({ ea_live_url: "https://check-for-flooding.service.gov.uk/station/0890TH" }), { ref: "0890TH", rloi: null, offset: 0 });
  assert.deepEqual(feedOf({ source: "ea", ea_ref: "E1", gov_offset_m: 0.35 }), { ref: "E1", rloi: null, offset: 0.35 });
  assert.equal(feedOf({ source: "nrw", ea_ref: "H060000579", ea_live_url: "https://rivers-and-seas.naturalresources.wales/" }), null);
  assert.equal(feedOf({ ea_live_url: "" }), null);
});

test("readings and stations from the API's answers", () => {
  const rs = parseReadings({ items: [
    { dateTime: "2026-12-21T16:30:00Z", measure: "http://environment.data.gov.uk/flood-monitoring/id/measures/48137-level-stage-i-15_min-m", value: 1.203 },
    { dateTime: "2026-12-21T16:30:00Z", measure: "http://x/id/measures/48137-flow--i-15_min-m3_s", value: [2.5, 2.6] },
    { dateTime: "bad", measure: "m", value: 1 }, { dateTime: "2026-12-21T16:30:00Z", measure: "m" },
  ] });
  assert.deepEqual(rs, [
    { t: T("2026-12-21T16:30:00Z"), measure: "48137-level-stage-i-15_min-m", v: 1.203 },
    { t: T("2026-12-21T16:30:00Z"), measure: "48137-flow--i-15_min-m3_s", v: 2.5 },
  ]);
  assert.deepEqual(parseReadings(null), []);
  assert.deepEqual(parseStations({ items: [{ stationReference: "022001" }, {}] }), ["022001"]);
  assert.deepEqual(parseStations({ items: [{ "@id": "http://environment.data.gov.uk/flood-monitoring/id/stations/055002_TG_301", stationReference: "055002_TG 301" }] }), ["055002_TG_301"]);
});

test("the hours compared: our newest readings, missing hours skipped", () => {
  const c = checkHours(OBS, 4);
  assert.deepEqual(c.map((x) => x.t), [T("2026-12-21T07:00:00Z"), T("2026-12-21T08:00:00Z"), T("2026-12-21T09:00:00Z"), T("2026-12-21T10:00:00Z")]);
  assert.deepEqual(c.map((x) => x.m), [1.04, 1.05, 1.06, 1.24]);
});

test("measure: the level measure that agrees with our readings; not a flow, not a downstream stage", () => {
  const checks = checkHours(OBS, 4);
  const rs = [
    ...series("X-flow--i-15_min-m3_s", "2026-12-21T07:00:00Z", 13, ours),
    ...series("X-level-downstage-i-15_min-mASD", "2026-12-21T07:00:00Z", 13, (i) => ours(i) - 0.4),
    ...series("X-level-stage-i-15_min-mASD", "2026-12-21T07:00:00Z", 13, (i) => ours(i) + 0.004),
  ];
  const c = chooseMeasure(rs, checks, 0);
  assert.equal(c.measure, "X-level-stage-i-15_min-mASD");
  assert.equal(c.n, 4);
  assert.ok(Math.abs(c.worst - 0.004) < 1e-9);
  assert.equal(chooseMeasure(series("X-level-stage-i-15_min-m", "2026-12-21T07:00:00Z", 13, (i) => ours(i) + 0.05), checks, 0), null);
  const tie = [...series("X-level-1-i-15_min-m", "2026-12-21T07:00:00Z", 13, ours), ...series("X-level-stage-i-15_min-m", "2026-12-21T07:00:00Z", 13, ours)];
  assert.equal(chooseMeasure(tie, checks, 0).measure, "X-level-stage-i-15_min-m");
});

test("offset: our level is the feed's less the gauge's offset", () => {
  const checks = checkHours(OBS, 4);
  const rs = series("X-level-stage-i-15_min-m", "2026-12-21T07:00:00Z", 30, (i) => ours(i) + 0.35);
  assert.equal(chooseMeasure(rs, checks, 0), null);
  assert.equal(chooseMeasure(rs, checks, 0.35).measure, "X-level-stage-i-15_min-m");
  const pts = liveAfter(rs, "X-level-stage-i-15_min-m", 0.35, T("2026-12-21T10:00:00Z"));
  assert.equal(pts[0].t, T("2026-12-21T10:15:00Z"));
  assert.equal(pts[0].m, Math.round((ours(13) + 0.35 - 0.35) * 1000) / 1000);
});

test("measure: too few hours with a feed reading is no agreement", () => {
  const checks = checkHours(OBS, 4);
  assert.equal(chooseMeasure([{ t: T("2026-12-21T10:00:00Z"), measure: "X-level-stage-i-15_min-m", v: 1.24 }], checks, 0), null);
  const off = checks.map((c) => ({ t: c.t + 10 * 60e3, measure: "X-level-stage-i-15_min-m", v: c.m }));
  assert.equal(chooseMeasure(off, checks, 0), null);
  assert.equal(chooseMeasure([], [], 0), null);
});

test("the readings after ours: in time order, once each, a lone spike dropped", () => {
  const m = "X-level-stage-i-15_min-m";
  const rs = [
    { t: T("2026-12-21T10:30:00Z"), measure: m, v: 1.22 }, { t: T("2026-12-21T10:15:00Z"), measure: m, v: 1.23 },
    { t: T("2026-12-21T10:15:00Z"), measure: m, v: 1.23 }, { t: T("2026-12-21T10:00:00Z"), measure: m, v: 1.24 },
    { t: T("2026-12-21T10:45:00Z"), measure: m, v: 9.9 }, { t: T("2026-12-21T11:00:00Z"), measure: m, v: 1.21 },
    { t: T("2026-12-21T11:00:00Z"), measure: "other", v: 5 },
  ];
  assert.deepEqual(liveAfter(rs, m, 0, T("2026-12-21T10:00:00Z")).map((p) => [p.t, p.m]),
    [[T("2026-12-21T10:15:00Z"), 1.23], [T("2026-12-21T10:30:00Z"), 1.22], [T("2026-12-21T11:00:00Z"), 1.21]]);
  const rise = [{ t: 0, m: 1 }, { t: Q, m: 1.6 }, { t: 2 * Q, m: 1.7 }];
  assert.deepEqual(despike(rise), rise);
});

test("merge: our hourly readings, then the feed's after the newest of them", () => {
  const h = hourlySeries(OBS);
  assert.equal(h.length, 7);
  const live = [{ t: T("2026-12-21T10:00:00Z"), m: 9 }, { t: T("2026-12-21T10:15:00Z"), m: 1.23 }];
  const s = mergeSeries(h, live);
  assert.equal(s.length, 8);
  assert.deepEqual(s[s.length - 1], { t: T("2026-12-21T10:15:00Z"), m: 1.23 });
  assert.deepEqual(mergeSeries([], live), live);
  assert.deepEqual(hourlySeries(null), []);
});

test("newest: the feed's only when newer than ours", () => {
  const live = [{ t: T("2026-12-21T16:15:00Z"), m: 1.205 }, { t: T("2026-12-21T16:30:00Z"), m: 1.203 }];
  assert.deepEqual(newerReading(T("2026-12-21T10:00:00Z"), live), live[1]);
  assert.equal(newerReading(T("2026-12-21T16:30:00Z"), live), null);
  assert.equal(newerReading(T("2026-12-21T17:00:00Z"), live), null);
  assert.equal(newerReading(T("2026-12-21T10:00:00Z"), []), null);
  assert.equal(newerReading(T("2026-12-21T10:00:00Z"), null), null);
  assert.deepEqual(newerReading(null, live), live[1]);
});

test("trend: against 3 hours before (else 2, else 4), 2 cm either way", () => {
  const at = (h, m) => ({ t: T("2026-12-21T10:00:00Z") + h * H, m });
  assert.equal(trendOf([at(0, 1.24), at(1, 1.23), at(3, 1.203)]), "falling");
  assert.equal(trendOf([at(0, 1.2), at(3, 1.21)]), "steady");
  assert.equal(trendOf([at(0, 1.2), at(3, 1.22)]), "rising");
  assert.equal(trendOf([at(1, 1.2), at(3, 1.3)]), "rising");
  assert.equal(trendOf([at(0, 1.4), at(4, 1.3)]), "falling");
  assert.equal(trendOf([at(0, 1.2), at(4.5, 1.3)]), null);
  assert.equal(trendOf([]), null);
});

test("band: the newest reading's own band against the gauge's thresholds", () => {
  const thr = [0.6, 0.9, 1.22];
  assert.equal(bandOf(1.24, thr), 3);
  assert.equal(bandOf(1.203, thr), 2);
  assert.equal(bandOf(1.22, thr), 3);
  assert.equal(bandOf(0.5, thr), 0);
  assert.equal(bandOf(1.0, [0.6, null, null]), 1);
  assert.equal(bandOf(1.0, [null, null, null]), null);
});
