import { test } from "node:test";
import assert from "node:assert/strict";
import { ABOVE, chanceOver, CONTROLLED, controlledM, MAY, mayOnDay, mayWithin24, thrOf } from "../src/lib/controlled.mjs";
import { CONTROLLED_M } from "../src/lib/controlledlevels.mjs";
import { gaugeState, hourlyRows, keyMatch, markText, markOf, panelLists, stateWords, withPath } from "../src/lib/gaugestate.ts";
import { needsFile } from "../src/lib/hourly.ts";
import { gaugeCodes } from "../src/lib/mapcode.mjs";
import { lineSet } from "../src/lib/riverlines.ts";
import { hourlyStrip, stripText } from "../src/lib/strip.ts";

const ID = 10860863606, T = controlledM(ID);
const DAYS = ["2026-12-21", "2026-12-22", "2026-12-23"], NOW = Date.parse("2026-12-21T11:30:00Z"), ISSUE = "2026-12-21T10:00Z";
const file = (now, w, over = {}) => ({ id: ID, issue: ISSUE, held: 0, now, thr: [6801, 6833, 6912], p: {}, wmax: { 24: w },
  fc: { t0: "2026-12-21T11:00Z", m: [now, now + 10, now] }, ...over });
const sum = (row, f) => ({ schema: "1.1", issue: ISSUE, made: ISSUE, hours: 72, usable: [1, 1, 0], g: [row], ...(f ? { files: new Map([[ID, f]]) } : {}) });
const st = (codes, row, f) => gaugeState(codes, DAYS, row ? hourlyRows(sum(row, f), NOW)?.get(ID) : null, NOW, ID);
const none = (x) => { assert.equal(x.now, 0); assert.equal(x.up, 0); assert.equal(x.fall, null); };

test("the table: Reading's height, and nothing at another gauge", () => {
  assert.equal(T, 7.25);
  assert.equal(controlledM(1), null);
  assert.ok(Object.values(CONTROLLED_M).every(Number.isFinite));
  assert.deepEqual(thrOf(ID, { q90: 6.8, q95: 6.83, q99: 6.91 }), [null, null, null]);
  assert.deepEqual(thrOf(1, { q90: 1, q95: 2, q99: 3 }), [1, 2, 3]);
});

test("in its range: no band, no rise and no fall, whatever the bands say", () => {
  for (const x of [st([0, 0, 0, 0]), st([0, 0, 0, 0], [ID, 2, 10, 24, 1, 0]), st([0, 0, 0, 0], [ID, 3, 10, 24, 3, 0, null, [1, 5]]),
    st([0, 0, 0, 0], [ID, 2, 10, 24, 1, 0], file(6830, [6800, 6850, 6950]))]) {
    none(x);
    assert.deepEqual(stateWords(x, NOW), { main: CONTROLLED, band: 0, sub: "" });
    assert.equal(markText(markOf(x)), CONTROLLED);
    for (const k of ["r", "h", "v", "up", "dn"]) assert.equal(keyMatch(x, [k]), false, k);
  }
});

test("above its range: Very high's mark in its own words", () => {
  for (const x of [st([32, 0, 0, 0]), st([0, 0, 0, 0], [ID, 3, 10, 24, 3, 0], file(7300, [7250, 7350, 7450]))]) {
    assert.equal(x.now, 3); assert.equal(x.up, 0);
    assert.equal(stateWords(x, NOW).main, ABOVE);
    assert.equal(keyMatch(x, ["v"]), true);
  }
  none(st([0, 0, 0, 0], [ID, 3, 10, 24, 3, 0], file(Math.round(T * 1000), [7000, 7050, 7100])));
});

test("may rise above it: 30% where chances are given, else the most likely highest", () => {
  const row = [ID, 3, 10, 24, 1, 0], x = st([0, 0, 0, 0], row, file(7000, [7000, 7200, 7500]));
  assert.equal(x.now, 0); assert.equal(x.up, 3);
  assert.equal(stateWords(x, NOW).main, MAY); assert.equal(markText(markOf(x)), MAY);
  assert.equal(keyMatch(x, ["up"]), true);
  assert.equal(mayWithin24(file(7000, [7000, 7100, 7300]), T), false);
  assert.equal(mayWithin24(file(7000, [7000, 7200, 7500], { p: undefined }), T), false);
  assert.equal(mayWithin24(file(7000, [7000, 7260, 7500], { p: undefined }), T), true);
  assert.equal(mayWithin24(file(7000, [7000, 7260, 7500], { held: 1 }), T), null);
  assert.equal(withPath(st([0, 0, 0, 0]), file(7000, [7000, 7200, 7500]), null, NOW).up, 3);
  assert.equal(withPath(st([0, 0, 0, 0]), file(7300, [7300, 7400, 7500]), null, NOW).now, 3);
  assert.equal(withPath(st([0, 0, 0, 0]), file(7300, [7300, 7400, 7500]), null, NOW).up, 0);
  assert.equal(st([0, 31, 0, 0]).up, 3);
  none(st([0, 0, 0, 31]));
});

test("chances from percentiles, and the map's codes", () => {
  const pts = [[1, 0.05], [2, 0.5], [3, 0.95]];
  assert.ok(Math.abs(chanceOver(pts, 2) - 0.5) < 1e-9); assert.ok(Math.abs(chanceOver(pts, 2.5) - 0.275) < 1e-9);
  assert.equal(chanceOver(pts, -2), 1); assert.equal(chanceOver(pts, 9), 0);
  const q = { q05: 7, q25: 7.1, q50: 7.2, q75: 7.3, q95: 7.4, q99: 7.5 };
  assert.equal(mayOnDay(q, T, true), true); assert.equal(mayOnDay(q, T, false), false); assert.equal(mayOnDay(null, T, true), false);
  const lead = (lead, m) => ({ lead, p: { q90: 0.99, q95: 0.9, q99: 0.6 }, usable: { q90: true, q95: true, q99: true }, quantiles_m: Object.fromEntries(Object.entries(q).map(([k, v]) => [k, v + m])) });
  const f = { leads: [lead(1, 0), lead(2, -0.3)] }, ld = [{ lead: 1 }, { lead: 2 }, { lead: 3 }];
  assert.deepEqual(gaugeCodes({ id: ID, status: "forecast", now_status: "high", level_now_m: 6.85 }, f, ld), [0, 31, 0, -1]);
  assert.equal(gaugeCodes({ id: ID, status: "forecast", now_status: "very_high", level_now_m: 7.3 }, f, ld)[0], 32);
  assert.deepEqual(gaugeCodes({ id: ID, status: "held" }, f, ld), [-1, -1, -1, -1]);
});

test("the file is asked for only where the row leaves the question open", () => {
  const g = [[ID, 0, null, null, 1, 0], [ID, 2, 1, 1, 0, 0], [ID, 0, null, null, 2, 0], [ID, 3, 1, 1, 3, 1], [1, 3, 1, 1, 3, 0]];
  assert.deepEqual(g.map((r) => needsFile(sum(r)).length), [0, 1, 1, 0, 0]);
});

test("river lines: a gauge in its range gives no band, and no fitted level takes its place", () => {
  const c = [-200000, 5200000, 1000, 1000];
  const level = lineSet({ features: [{ properties: { u: 1, d: 2, w: 0.5 }, c }, { properties: { u: 2, d: 9, w: 0.5 }, c }] },
    { features: [{ properties: { g: 2, s: "u" }, c }] }, [3, 3]);
  const n = (b, q) => level(new Map(b), new Set(q)).features.map((f) => f.properties.n);
  assert.deepEqual(n([[1, 1]], [2]), [1, 0, 0]);
  assert.deepEqual(n([], [2]), [0, 0, 0]);
  assert.deepEqual(n([[2, 3]], []), [3, 3, 3]);
});

test("the river page's strip in the gauge's own words", () => {
  const s = hourlyStrip(file(6900, [6900, 6950, 7000]), Date.parse(ISSUE), NOW);
  assert.ok(stripText(s, NOW, true).startsWith(`${CONTROLLED} to `));
  const over = hourlyStrip(file(7300, [7300, 7350, 7400]), Date.parse(ISSUE), NOW);
  assert.ok(stripText(over, NOW, true).startsWith(ABOVE));
  assert.ok(!/Raised|High|Normal/.test(stripText(over, NOW, true)));
});

test("the lists: may rise above comes first in Rising; above it in Highest now; in its range in neither", () => {
  const g = [1, 2, 3].map((id) => ({ id, lat: 51, lon: -1 })), up = { now: 0, up: 1, at: NOW + 1, day: null, fall: null, hourly: true }, view = [[-2, 50, 0, 52], [-1, 51], NOW];
  const may = st([0, 0, 0, 0], [ID, 3, 10, 24, 1, 0], file(7000, [7000, 7200, 7500])), l = panelLists(g, new Map([[1, up], [2, may], [3, st([32, 0, 0, 0])]]), ...view);
  assert.deepEqual([l.rising.map((x) => x.id), l.high.map((x) => x.id)], [[2, 1], [3]]);
  assert.deepEqual(panelLists(g, new Map([[1, st([0, 0, 0, 0])]]), ...view), { rising: [], high: [] });
});
