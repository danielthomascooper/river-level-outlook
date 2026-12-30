import { test } from "node:test";
import assert from "node:assert/strict";
import { chartText } from "../src/lib/charttext.ts";

const NOW = Date.parse("2026-12-22T11:00:00Z"), FROM = NOW - 2 * 86400e3;
const base = { now: NOW, thr: [0.65, 0.9, 1.4], hourly: null, live: null, daily: [], leads: [], peak: null };
const obs = { t0: "2026-12-22T08:00Z", l: [500, null, 700] };

test("hourly: now, the range shown, the peak ahead with its range", () => {
  const t = chartText({ ...base, hourly: { obs, fc: {} }, peak: { m: 1.02, lo: 0.8, hi: 1.3, t: Date.parse("2026-12-22T20:00Z"), past: false, label: "" } }, FROM);
  assert.equal(t, "River level chart. Now 0.70 m, Raised, at 10:00. Readings shown 0.50–0.70 m. Most likely peak 1.02 m, High, around 20:00 tonight, 9 in 10 range 0.80–1.30 m. Raised starts at 0.65 m.");
});
test("hourly with no peak ahead says so", () => {
  assert.match(chartText({ ...base, hourly: { obs, fc: {} } }, FROM), /No higher peak forecast/);
});
test("daily: the highest forecast day", () => {
  const lead = (date, m) => ({ date, quantiles_m: { q05: m - 0.1, q50: m, q95: m + 0.2 } });
  assert.match(chartText({ ...base, daily: [{ date: "2026-12-21", m: 0.4 }], leads: [lead("2026-12-22", 0.5), lead("2026-12-23", 0.7)] }, FROM),
    /Latest daily highest 0\.40 m, Normal, .*21 Dec.* Highest forecast day .*23 Dec.*, most likely 0\.70 m, Raised, 9 in 10 range 0\.60–0\.90 m/);
});
test("no forecast, and readings before the time shown left out", () => {
  const t = chartText({ ...base, daily: [{ date: "2026-10-29", m: 7.4 }, { date: "2026-12-21", m: 0.4 }] }, FROM);
  assert.ok(t.includes("No forecast") && !t.includes("7.40"));
});
test("a gauge fault: said, and no band read from its levels", () => {
  const t = chartText({ ...base, heldSince: "2026-09-22", daily: [{ date: "2026-12-20", m: 0 }, { date: "2026-12-21", m: 0 }] }, FROM);
  assert.ok(t.includes("Gauge fault since 22 Sep 2026") && !t.includes("Normal"));
});
test("a peak that is the 24-hour maximum is given with no time", () => {
  const t = chartText({ ...base, hourly: { obs, fc: {} }, peak: { m: 1.02, lo: 0.8, hi: 1.3, t: Date.parse("2026-12-22T20:00Z"), past: false, label: "", day: true } }, FROM);
  assert.ok(t.includes("Highest in the next 24 hours, most likely 1.02 m, High, 9 in 10 range 0.80–1.30 m") && !t.includes("20:00"));
});
