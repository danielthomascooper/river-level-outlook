import { test } from "node:test";
import assert from "node:assert/strict";
import { dayEnded, dayLabel, hourText, latestReading, liveFrom, observedToOf, openWindows, peakLabel, waterDayOf } from "../src/lib/when.ts";

const T = (iso) => Date.parse(iso);
const DAYS = ["2026-12-20", "2026-12-21", "2026-12-22"];
const SUMMER = ["2026-07-01", "2026-07-02", "2026-07-03"];

test("the water day in progress turns over at 09:00 GMT", () => {
  assert.equal(waterDayOf(T("2026-12-21T08:59:59Z")), "2026-12-20");
  assert.equal(waterDayOf(T("2026-12-21T09:00:00Z")), "2026-12-21");
  assert.equal(waterDayOf(T("2026-07-02T08:59:00Z")), "2026-07-01");
  assert.equal(waterDayOf(T("2026-07-02T09:00:00Z")), "2026-07-02");
});

test("a day has ended once its closing 09:00 GMT has passed, and never without a clock", () => {
  assert.equal(dayEnded("2026-12-20", T("2026-12-21T08:59:00Z")), false);
  assert.equal(dayEnded("2026-12-20", T("2026-12-21T09:00:00Z")), true);
  assert.equal(dayEnded("2026-12-20", null), false);
  assert.equal(liveFrom(DAYS, null), 0);
  assert.equal(liveFrom(DAYS, T("2026-12-20T10:10:00Z")), 0);
  assert.equal(liveFrom(DAYS, T("2026-12-21T00:00:00Z")), 0);
  assert.equal(liveFrom(DAYS, T("2026-12-21T08:59:00Z")), 0);
  assert.equal(liveFrom(DAYS, T("2026-12-21T09:00:00Z")), 1);
  assert.equal(liveFrom(DAYS, T("2026-12-21T09:38:00Z")), 1);
  assert.equal(liveFrom(DAYS, T("2026-12-22T09:00:00Z")), 2);
  assert.equal(liveFrom(DAYS, T("2026-12-23T09:00:00Z")), 3);
  assert.equal(liveFrom(SUMMER, T("2026-07-02T08:59:00Z")), 0);
  assert.equal(liveFrom(SUMMER, T("2026-07-02T09:00:00Z")), 1);
});

test("day names in winter: Today by the calendar, and 'To 09:00' for the day still running after midnight", () => {
  const at = (iso) => DAYS.map((d) => dayLabel(d, T(iso)));
  assert.deepEqual(DAYS.map((d) => dayLabel(d, null)), ["Sun", "Mon", "Tue"]);
  assert.deepEqual(at("2026-12-20T10:10:00Z"), ["Today", "Mon", "Tue"]);
  assert.deepEqual(at("2026-12-20T23:59:00Z"), ["Today", "Mon", "Tue"]);
  assert.deepEqual(at("2026-12-21T00:00:00Z"), ["To 09:00", "Today", "Tue"]);
  assert.deepEqual(at("2026-12-21T08:59:00Z"), ["To 09:00", "Today", "Tue"]);
  assert.deepEqual(at("2026-12-21T09:00:00Z").slice(1), ["Today", "Tue"]);
});

test("day names in summer: local midnight is 23:00 GMT and the day closes at 10:00", () => {
  const at = (iso) => SUMMER.map((d) => dayLabel(d, T(iso)));
  assert.deepEqual(at("2026-07-01T22:59:00Z"), ["Today", "Thu", "Fri"]);
  assert.deepEqual(at("2026-07-01T23:00:00Z"), ["To 10:00", "Today", "Fri"]);
  assert.deepEqual(at("2026-07-02T08:59:00Z"), ["To 10:00", "Today", "Fri"]);
  assert.deepEqual(at("2026-07-02T09:00:00Z").slice(1), ["Today", "Fri"]);
});

test("day names across the clock changes", () => {
  // BST ends at 01:00 GMT on 25 Oct 2026.
  assert.equal(dayLabel("2026-10-24", T("2026-10-24T22:59:00Z")), "Today");
  assert.equal(dayLabel("2026-10-24", T("2026-10-24T23:30:00Z")), "To 09:00");
  assert.equal(dayLabel("2026-10-25", T("2026-10-24T23:30:00Z")), "Today");
  // BST starts at 01:00 GMT on 29 Mar 2026.
  assert.equal(dayLabel("2026-03-28", T("2026-03-29T00:30:00Z")), "To 10:00");
  assert.equal(liveFrom(["2026-03-28", "2026-03-29"], T("2026-03-29T08:59:00Z")), 0);
  assert.equal(liveFrom(["2026-03-28", "2026-03-29"], T("2026-03-29T09:00:00Z")), 1);
});

test("the daily figure is labelled with when its 24 hours closed", () => {
  assert.equal(observedToOf("2026-12-19"), "2026-12-20T09:00:00Z");
  assert.equal(peakLabel("2026-12-20T09:00:00Z"), "Peak to 09:00 Sun");
  assert.equal(peakLabel(observedToOf("2026-06-30")), "Peak to 10:00 Wed");
});

test("hourly times say today, tomorrow or the weekday", () => {
  const now = T("2026-12-21T10:03:00Z");
  assert.equal(hourText(T("2026-12-21T16:00:00Z"), now), "16:00");
  assert.equal(hourText(T("2026-12-22T04:00:00Z"), now), "04:00 tomorrow");
  assert.equal(hourText(T("2026-12-23T04:00:00Z"), now), "04:00 Wed");
  assert.equal(hourText(T("2026-12-22T04:00:00Z"), T("2026-12-22T00:30:00Z")), "04:00");
  assert.equal(hourText(T("2026-12-20T22:00:00Z"), now), "22:00 Sun");
  assert.equal(hourText(T("2026-07-01T23:00:00Z"), T("2026-07-01T22:30:00Z")), "00:00 tomorrow");
});

test("an hourly window is dropped once it has closed", () => {
  const issue = "2026-12-21T04:00Z", ws = ["6", "12", "24"];
  assert.deepEqual(openWindows(ws, issue, T("2026-12-21T09:38:00Z")), ["6", "12", "24"]);
  assert.deepEqual(openWindows(ws, issue, T("2026-12-21T10:00:00Z")), ["12", "24"]);
  assert.deepEqual(openWindows(ws, issue, T("2026-12-21T10:03:00Z")), ["12", "24"]);
  assert.deepEqual(openWindows(ws, issue, T("2026-12-21T16:00:00Z")), ["24"]);
  assert.deepEqual(openWindows(ws, issue, T("2026-12-22T04:00:00Z")), []);
});

test("the newest hourly reading and its trend", () => {
  const l = [734, 711, 691, 663, 629, 605, 566, 539, 507, 477, 453];
  const r = latestReading("2026-12-20T18:00Z", l);
  assert.equal(r.t, T("2026-12-21T04:00:00Z"));
  assert.equal(r.mm, 453);
  assert.equal(r.trend, "falling");
  assert.equal(latestReading("2026-12-21T00:00Z", [500, 505, 510, 525, null]).trend, "rising");
  assert.equal(latestReading("2026-12-21T00:00Z", [500, 505, 510, 525, null]).t, T("2026-12-21T03:00:00Z"));
  assert.equal(latestReading("2026-12-21T00:00Z", [500, 495, 490, 485]).trend, "steady");
  assert.equal(latestReading("2026-12-21T00:00Z", [null, null, 500]).trend, null);
  assert.equal(latestReading("2026-12-21T00:00Z", [null, null]), null);
});
