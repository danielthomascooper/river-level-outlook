import { test } from "node:test";
import assert from "node:assert/strict";
import { levelsTime } from "../src/lib/levelstime.ts";

const T = (iso) => Date.parse(iso);
const OBS = "2026-12-23T09:00:00Z", ISSUE = "2026-12-23T16:00Z";
const at = (iso, issue = ISSUE, obs = OBS) => levelsTime(issue, obs, T(iso));

test("no time is claimed before the clock and the hourly summary are known", () => {
  assert.equal(levelsTime(ISSUE, OBS, null).time, null);
  assert.equal(levelsTime(undefined, OBS, T("2026-12-23T17:00Z")).time, null);
});

test("a current hourly issue is Now, with the hour its levels were read", () => {
  assert.deepEqual(at("2026-12-23T17:00Z"), { head: "Now", time: "levels at 16:00", late: false, ahead: "Next 24 h" });
  assert.equal(at("2026-12-24T01:00Z", "2026-12-23T22:00Z").time, "levels at 22:00 yesterday");
  assert.equal(at("2026-07-01T11:00Z", "2026-07-01T10:00Z", "2026-07-01T09:00:00Z").time, "levels at 11:00");
});

test("one whose successor is overdue is not called Now", () => {
  assert.equal(at("2026-12-23T23:59Z").head, "Now");
  assert.deepEqual(at("2026-12-24T00:30Z"), { head: "Levels at 16:00 yesterday", time: "8 h ago", late: true, ahead: "Next 24 h" });
});

test("past nine hours, or without a summary, it is the daily peak the marks fall back to", () => {
  const daily = { head: "Peak to 09:00 Wed", time: "16 h ago", late: false, ahead: "Forecast" };
  assert.deepEqual(at("2026-12-24T01:01Z"), daily);
  assert.deepEqual(at("2026-12-24T01:01Z", null), daily);
  assert.deepEqual(at("2026-12-24T01:01Z", "nonsense"), daily);
});

test("a daily outlook that was not replaced is late, and says how old", () => {
  assert.equal(at("2026-12-24T11:40Z", null).late, false);
  assert.equal(at("2026-12-24T11:50Z", null).late, true);
  assert.equal(at("2026-12-26T10:00Z", null).time, "3 days ago");
});
