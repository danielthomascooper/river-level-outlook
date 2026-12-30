import { test } from "node:test";
import assert from "node:assert/strict";
import { heldReading, heldShort } from "../src/lib/held.ts";

const NOW = Date.parse("2026-12-22T15:30:00Z"), thr = [0.65, 0.9, 1.4];
const file = (t0, l) => ({ obs: { t0, l } });

test("reading: the newest hourly one, with its band and trend when from the last 24 hours", () => {
  const g = { thr, hourly: file("2026-12-22T01:00Z", [700, 690, 680, 670, 660, null, null]), observed: [{ date: "2026-12-20", m: 0.5 }], faulty: false };
  assert.deepEqual(heldReading(g, NOW), { m: 0.66, band: 1, time: "05:00", trend: "falling" });
});
test("reading: an older one is a height and a time only", () => {
  const g = { thr, hourly: file("2026-12-20T10:00Z", [700, 700]), observed: [], faulty: false };
  assert.deepEqual(heldReading(g, NOW), { m: 0.7, band: null, time: "11:00 Sun", trend: null });
});
test("reading: with no hourly reading the last daily highest, up to a week old", () => {
  const g = { thr, hourly: file("2026-12-20T10:00Z", [null, null]), observed: [{ date: "2026-12-16", m: 0.4 }, { date: "2026-12-18", m: 0.7 }], faulty: false };
  const r = heldReading(g, NOW);
  assert.equal(r.m, 0.7); assert.equal(r.band, null); assert.match(r.time, /^highest .*18 Dec/);
  assert.equal(heldReading({ ...g, observed: [{ date: "2026-10-29", m: 7.46 }] }, NOW), null);
});
test("reading: none from a gauge whose readings look wrong", () => {
  assert.equal(heldReading({ thr, hourly: file("2026-12-22T09:00Z", [0, 0]), observed: [{ date: "2026-12-21", m: 0 }], faulty: true }, NOW), null);
});
test("reason: one short line for every kind of hold", () => {
  const say = (held_reason, held_public = null, held_since = null, any = false) => heldShort({ held_reason, held_public, held_since }, any);
  assert.equal(say("no complete level day"), "No forecast today: the latest day is incomplete");
  assert.equal(say("no level reading for the latest day", null, null, true), "No daily forecast today: the latest day's level is missing");
  assert.equal(say("C: no rain-gauge data in the last 3 hours"), "No forecast today: some readings are missing");
  assert.equal(say("C: the 09:00 reading looked wrong and was set aside"), "No forecast today: today's readings look unreliable");
  assert.equal(say("suppressed by operator: reads exactly 0.000 m since 2026-09-22 13:15", "This gauge has read exactly zero since 22 Sep 2026 (a sensor fault).", "2026-09-22"), "No forecast since 22 Sep 2026: sensor fault");
  assert.equal(say("sudden rise with no rain on 2026-07-21, not receded since (possible sensor fault)", "The level jumped with no rain and hasn't come back down, which looks like a sensor fault."), "No forecast since 21 Jul 2026: likely sensor fault");
});
