import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adjustToReading, correct, floored, FLOOR_MM, freshText, highOutrun, ruleAt, TIDAL } from "../src/lib/fresh.ts";
import { pathFall } from "../src/lib/hourly.ts";
import { chartText } from "../src/lib/charttext.ts";

const H = 3600e3, Q = 15 * 60e3;
const ISSUE = Date.parse("2026-12-24T10:00Z");
const fill = (f) => Array.from({ length: 72 }, (_, i) => f(i));
const file = (o = {}) => ({
  schema: "1.1", id: 1, issue: "2026-12-24T10:00Z", made: "2026-12-24T10:54:00Z", held: 0, why: null, thr: [1500, 1700, 2000], now: 1000,
  obs: { t0: "2026-12-22T11:00Z", l: Array(48).fill(1000) },
  fc: { t0: "2026-12-24T11:00Z", rain_h: 53, m: fill((i) => 1010 + 10 * i), lo50: fill((i) => 990 + 10 * i), hi50: fill((i) => 1030 + 10 * i),
        lo90: fill((i) => 910 + 10 * i), hi90: fill((i) => 1110 + 10 * i) }, ...o,
});
const readings = (mins, miss = () => 50) => fill((i) => i + 1).filter((i) => i * 15 <= mins).map((i) => ({ t: ISSUE + i * Q, m: (1000 + 2.5 * i + miss(i)) / 1000 }));
const at = (mins) => ISSUE + mins * 60e3;

test("the rule agrees with fresh.py to 1 mm", () => {
  const { cases } = JSON.parse(readFileSync(new URL("./fixtures/fresh-cases.json", import.meta.url)));
  assert.ok(cases.length >= 200);
  let worst = 0;
  for (const c of cases) {
    const [lo90, lo50, m, hi50, hi90] = c.q;
    const o = correct({ m, lo50, hi50, lo90, hi90 }, c.e, ruleAt(c.age, c.lead));
    [o.lo90, o.lo50, o.m, o.hi50, o.hi90].forEach((v, i) => { worst = Math.max(worst, Math.abs(v - c.out[i])); });
  }
  assert.ok(worst < 1, `worst difference ${worst} mm`);
  assert.ok(worst < 0.001, `worst difference ${worst} mm`);
});

test("the floor: 1 cm either side, the inner range inside, no bound across the line", () => {
  assert.deepEqual(floored({ m: 100, lo50: 99, hi50: 101, lo90: 98, hi90: 103 }), { m: 100, lo50: 99, hi50: 101, lo90: 100 - FLOOR_MM, hi90: 100 + FLOOR_MM });
  assert.deepEqual(floored({ m: 100, lo50: 104, hi50: 90, lo90: 102, hi90: 95 }), { m: 100, lo50: 100, hi50: 100, lo90: 90, hi90: 110 });
  assert.deepEqual(floored({ m: 100, lo50: 80, hi50: 120, lo90: 50, hi90: 160 }), { m: 100, lo50: 80, hi50: 120, lo90: 50, hi90: 160 });
});

test("the forecast starts at the newest reading and rejoins the issued line after 48 hours", () => {
  const h = file(), before = JSON.stringify(h), f = adjustToReading(h, readings(255), at(260));
  assert.equal(f.t, at(255));
  assert.equal(Math.round(f.e * 1000) / 1000, 50);
  assert.equal(f.pts[0].t, at(300));
  assert.equal(f.pts.length, 72 - 4);
  assert.ok(Math.abs(f.pts[0].m - (1050 + 1.1 * 50)) < 1e-6);
  const last = f.pts[f.pts.length - 1];
  assert.equal(last.m, 1720);
  for (const p of f.pts) assert.ok(p.lo90 <= p.lo50 && p.lo50 <= p.m && p.m <= p.hi50 && p.hi50 <= p.hi90 && p.hi90 - p.m >= FLOOR_MM && p.m - p.lo90 >= FLOOR_MM);
  assert.equal(JSON.stringify(h), before);
  assert.equal(freshText(h.issue, f), "Forecast from 10:00, adjusted to the 14:15 reading");
});

test("the miss is the middle one of the last three readings'", () => {
  const f = adjustToReading(file(), readings(240, (i) => (i === 16 ? 300 : 20)), at(245));
  assert.equal(Math.round(f.e), 20);
  assert.ok(Math.abs(f.m - 1.34) < 1e-9);
});

test("left as issued", () => {
  const r = readings(240), now = at(245);
  assert.equal(adjustToReading(null, r, now), "no forecast");
  assert.equal(adjustToReading(file({ held: 1, fc: undefined }), r, now), "no forecast");
  assert.equal(adjustToReading(file({ now: null }), r, now), "no forecast");
  assert.equal(adjustToReading({ ...file(), fc: { ...file().fc, t0: "2026-12-24T06:00Z" } }, r, now), "no forecast");
  assert.equal(adjustToReading(file(), null, now), "no newer reading");
  assert.equal(adjustToReading(file(), readings(0), now), "no newer reading");
  assert.equal(adjustToReading(file(), readings(15), at(20)), "few readings");
  assert.equal(typeof adjustToReading(file(), r, at(240 + 179)), "object");
  assert.equal(adjustToReading(file(), r, at(240 + 180)), "old reading");
  assert.equal(adjustToReading(file(), readings(540), at(545)), "old issue");
  assert.equal(adjustToReading(file(), readings(240, (i) => (i === 16 ? 560 : 20)), now), "jump");
  assert.equal(adjustToReading(file(), readings(240, (i) => (i === 16 ? -520 : 20)), now), "jump");
});

test("the fall is still the issued line's, and the chart's words name the reading", () => {
  const fall = file({ now: 1600, fc: { ...file().fc, m: fill((i) => 1590 - 10 * i) } });
  const issued = pathFall(fall, 1), f = adjustToReading(fall, readings(240, () => 700), at(245));
  assert.ok(issued && typeof f === "object");
  assert.deepEqual(pathFall(fall, 1), issued);
  const d = { now: at(260), thr: [1.5, 1.7, 2], hourly: file(), live: readings(255), daily: [], leads: [], peak: null };
  assert.match(chartText({ ...d, fresh: adjustToReading(file(), readings(255), at(260)) }, 0), /Forecast from 10:00, adjusted to the 14:15 reading\./);
  assert.doesNotMatch(chartText(d, 0), /adjusted/);
});

test("the issued highest is dropped only when the moved range is wholly below it", () => {
  const low = adjustToReading(file(), readings(120, () => -300), at(125));
  assert.equal(typeof low, "object");
  const top = Math.max(...low.pts.filter((p) => p.t <= ISSUE + 24 * H).map((p) => p.hi90)) / 1000;
  assert.equal(highOutrun(low, { m: top + 0.01, from: ISSUE, to: ISSUE + 24 * H }), true);
  assert.equal(highOutrun(low, { m: top - 0.01, from: ISSUE, to: ISSUE + 24 * H }), false);
  const on = adjustToReading(file(), readings(120, () => 0), at(125));
  assert.equal(highOutrun(on, { m: 1.25, from: ISSUE, to: ISSUE + 24 * H }), false);
});

test("the tide's gauges are listed once each", () => {
  assert.equal(TIDAL.size, 43);
  assert.ok(TIDAL.has(39001) && TIDAL.has(10751782282));
});
