// Runs on real files of 21 Dec 2026 (test/fixtures) and on made-up series for cases they do not hold.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { answer, atText, bandOf, firstHour, nextHourlyAt } from "../src/lib/answer.ts";

const T = (iso) => Date.parse(iso);
const FX = JSON.parse(readFileSync(new URL("./fixtures/gauges-2026-12-21.json", import.meta.url), "utf8"));
const clone = (x) => JSON.parse(JSON.stringify(x));

function input(id, over = {}) {
  const f = clone(FX.gauges[id]);
  const t = f.thresholds_m;
  return {
    thr: [t.q90, t.q95, t.q99],
    record: { m: f.record_m, date: f.record_date },
    daily: { m: f.level_now_m, observedTo: FX.observedTo },
    recent: f.observed.map((o) => ({ date: o.date, m: o.level_max_m })),
    leads: f.status === "held" ? [] : f.leads,
    held: f.status === "held" ? { head: "No daily forecast today", why: f.held_public } : null,
    chances: f.chances !== false,
    hourly: f.hourly && f.hourly.schema ? f.hourly : null,
    usable: [1, 1, 0],
    ...over,
  };
}
const texts = (a) => a.lines.map((l) => l.text);
const NOW = T("2026-12-21T11:20:00Z");

test("below Raised and rising, a published chance: could reach High by a time tonight; the peak from the 24-hour maximum", () => {
  const a = answer(input(47001), NOW, "by");
  assert.equal(a.speaks, "hourly");
  assert.deepEqual(texts(a), [
    "Normal, rising",
    "Could reach High by 20:00 tonight",
    "Highest in the next 24 h: most likely 1.98 m (1.72 to 2.42 m)",
  ]);
  assert.equal(a.level.label, "now 1.48 m");
  assert.deepEqual([a.peak.m, a.peak.lo, a.peak.hi, a.peak.past], [1.979, 1.722, 2.419, false]);
  assert.deepEqual(a.lines[1].parts[1], { b: 2 });
});

test("the day cards: the day of the answer's peak shows that peak; the other days the daily forecast's own figures, with the hourly time of the highest", () => {
  const a = answer(input(47001), NOW);
  assert.deepEqual(a.cards.map((c) => [c.label, c.m, c.lo, c.hi, c.band, c.when, c.from]), [
    ["Today", 1.979, 1.722, 2.419, 1, "highest 21:00", "hourly"],
    ["Tue", 1.694, 1.513, 2.261, 1, "highest early", "daily"],
    ["Wed", 1.429, 1.3, 1.782, 0, "highest early", "daily"],
  ]);
});

test("a chance time that has passed since the issue is said in the past", () => {
  const i = input(47001);
  i.hourly.first = { b: 2, h: 2, w: 6 };
  const a = answer(i, T("2026-12-21T13:00:00Z"), "by");
  assert.equal(texts(a)[1], "Could have reached High by 12:00");
  assert.equal(texts(answer(i, T("2026-12-21T13:00:00Z"), "within"))[1], "Could reach High within 24 hours");
});

test("the wording of a rise (RISE_WORDING): the default is tiered by the band's 24-hour chance, with no hour", () => {
  const i = input(47001);
  assert.ok(i.hourly.p["24"][1] >= 0.475);
  assert.equal(texts(answer(i, NOW))[1], "Likely to reach High within 24 hours");
  assert.equal(texts(answer(i, NOW, "tiered"))[1], "Likely to reach High within 24 hours");
  assert.equal(texts(answer(i, NOW, "within"))[1], "Could reach High within 24 hours");
  const j = input(47001);
  for (const w of ["6", "12", "24"]) j.hourly.p[w][1] = Math.min(j.hourly.p[w][1], 0.4);
  assert.equal(texts(answer(j, NOW))[1], "Could reach High within 24 hours");
});

test("above High and falling: below High by a time; the peak passed, from the daily figure, above the record", () => {
  const a = answer(input(33033), NOW);
  assert.deepEqual(texts(a), [
    "High, falling",
    "Below High by about 23:00 tomorrow",
    "Peaked at 0.81 m yesterday · highest on record here (was 0.77 m, Jul 2025)",
  ]);
  assert.equal(a.peak.past, true);
  assert.equal(a.peak.m, 0.805);
});

test("today's card counts the readings since 09:00: the daily forecast's Very high today is already observed, so it stands", () => {
  const a = answer(input(33033), NOW);
  const [today, tue] = a.cards;
  assert.equal(today.from, "daily");
  assert.equal(today.band, 3);
  assert.equal(today.m, 0.325);
  assert.equal(today.when, "highest 09:00");
  assert.equal(tue.from, "daily");
  assert.equal(tue.m, 0.236);
});

test("disagreement today: the daily forecast says High today, the hourly most likely stays Raised: today's card follows the hourly, never above the answer", () => {
  const i = input(47001);
  i.leads[0].quantiles_m = { ...i.leads[0].quantiles_m, q50: 2.1, q75: 2.3, q95: 2.6 };
  const a = answer(i, NOW);
  const today = a.cards[0];
  assert.equal(today.from, "hourly");
  assert.equal(today.band, 1);
  assert.equal(today.m, 1.979);
  assert.deepEqual([today.lo, today.hi], [1.722, 2.419]);
  assert.equal(today.when, "highest 21:00");
  assert.equal(texts(a)[1], "Likely to reach High within 24 hours");
  assert.deepEqual(a.cards.slice(1).map((c) => c.from), ["daily", "daily"]);
});

test("a daily figure above the answer's peak on a day the hourly covers: the card follows the hourly", () => {
  const i = input(47001);
  i.leads[1].quantiles_m = { ...i.leads[1].quantiles_m, q50: 2.02 };
  const a = answer(i, NOW);
  const tue = a.cards[1];
  assert.equal(tue.from, "hourly");
  assert.ok(tue.m <= a.peak.m);
  assert.equal(tue.band, 1);
  i.leads[1].quantiles_m.q50 = 1.995;
  assert.equal(answer(i, NOW).cards[1].from, "daily");
});

test("no time on a card whose daily highest is still to come above an hourly highest that has passed", () => {
  const i = input(10860863606);
  const f = i.hourly.fc;
  f.m[49] = 7200; f.hi90[49] = 7400; f.hi50[49] = 7300;
  i.leads[0].quantiles_m = { ...i.leads[0].quantiles_m, q50: 6.9 };
  const today = answer(i, NOW).cards[0];
  assert.equal(today.from, "daily");
  assert.equal(today.m, 6.9);
  assert.equal(today.when, null);
  assert.equal(answer(input(10860863606), NOW).cards[0].when, "highest 09:00");
});

test("disagreement on a later day: the hourly most likely reaches High on Tue, the daily says Raised: Tue's card follows the hourly", () => {
  const i = input(47001);
  const f = i.hourly.fc;
  for (let k = 22; k <= 30; k++) { f.m[k] = 2100; f.lo50[k] = Math.min(f.lo50[k], 2050); f.hi50[k] = Math.max(f.hi50[k], 2150); f.lo90[k] = Math.min(f.lo90[k], 1900); f.hi90[k] = Math.max(f.hi90[k], 2500); }
  const a = answer(i, NOW);
  const tue = a.cards[1];
  assert.equal(tue.from, "hourly");
  assert.equal(tue.band, 2);
  assert.equal(tue.m, 2.1);
  assert.equal(a.cards[0].from, "daily");
  assert.match(texts(a)[1], /^Most likely reaches High around 09:00 tomorrow$/);
});

test("already above Raised and High, steady: no chance is spoken for a band already passed or not usable (Very high)", () => {
  const a = answer(input(10860863606), NOW);
  assert.deepEqual(texts(a), [
    "High, steady",
    "Below High by about 15:00",
    "Peaked at 6.89 m on Sat",
  ]);
  assert.ok(!texts(a).some((t) => /Very high|Could/.test(t)));
});

test("below Raised with a 10-30% chance: a small chance; under 10%: not expected", () => {
  assert.deepEqual(texts(answer(input(22006), NOW)), [
    "Normal, steady",
    "Small chance of reaching Raised in the next 24 hours",
    "Peak most likely 0.36 m around 12:00 tomorrow · could be 0.21–0.63 m",
  ]);
  const i = input(22006);
  i.hourly.p["24"][0] = 0.04;
  assert.equal(texts(answer(i, NOW))[1], "Not expected to reach Raised");
  assert.equal(texts(answer(input(22006, { usable: [0, 0, 0] }), NOW))[1], "Most likely stays Normal");
});

test("a gauge whose hourly file has no chances (provisional): the most likely level only, never 'could'", () => {
  const a = answer(input(13654177784), NOW);
  assert.deepEqual(texts(a), [
    "Normal, steady",
    "Most likely stays Normal",
    "Highest in the next 24 h: most likely 3.62 m (3.58 to 3.73 m)",
  ]);
});

test("no chances at the gauge and the hourly most likely line crossing a band: 'most likely reaches', with its time", () => {
  const i = input(13654177784);
  for (let k = 5; k < 30; k++) i.hourly.fc.m[k] = 3900;
  i.hourly.wmax["24"] = [3700, 3900, 4100];
  assert.equal(texts(answer(i, NOW))[1], "Most likely reaches Raised around 16:00");
});

test("Welsh, no hourly file: the daily figure and the daily forecast, day by day", () => {
  const a = answer(input(24074999615), NOW);
  assert.equal(a.speaks, "daily");
  assert.deepEqual(texts(a), [
    "High, falling",
    "Most likely Raised today, Normal from Tue",
    "Peaked at 2.57 m yesterday · daily peaks shown",
  ]);
  assert.equal(a.level.label, "2.57 m to 09:00");
  assert.ok(a.cards.every((c) => c.when === null && c.from === "daily"));
});

test("no chances published at a gauge with no hourly forecast: said once, and no chance is spoken", () => {
  const a = answer(input(24074999615, { chances: false }), NOW);
  assert.deepEqual(texts(a), [
    "High, falling",
    "Most likely Raised today, Normal from Tue",
    "Peaked at 2.57 m yesterday · chances are not published here",
  ]);
  const i = input(24074999615, { chances: false, daily: { m: 1.9, observedTo: FX.observedTo } });
  for (const l of i.leads) { l.quantiles_m.q50 = 1.95; l.p.q90 = 0.6; }
  assert.ok(!texts(answer(i, NOW)).some((t) => /Could|chance of/.test(t)));
});

test("daily only: a chance that is not usable stays unspoken (the hidden Welsh day-3 chance)", () => {
  const i = input(24074999615, { daily: { m: 1.9, observedTo: FX.observedTo } });
  for (const l of i.leads) l.quantiles_m.q50 = 1.95;
  i.leads[0].p.q90 = 0.04; i.leads[1].p.q90 = 0.04;
  i.leads[2].p.q90 = 0.6; i.leads[2].usable.q90 = false;
  const t = texts(answer(i, NOW));
  assert.equal(t[1], "Most likely Normal for the next 3 days");
  i.leads[2].usable.q90 = true;
  assert.equal(texts(answer(i, NOW))[1], "Could reach Raised on Wed");
});

test("daily only: could reach a band with a published 30%+ chance; not expected when every day is under 10%", () => {
  const i = input(47001, { hourly: null });
  assert.deepEqual(texts(answer(i, NOW)), ["Raised, rising", "Could reach High today", "Highest 1.77 m yesterday · daily peaks shown"]);
  const j = input(24074999615, { daily: { m: 1.9, observedTo: FX.observedTo } });
  for (const l of j.leads) { l.quantiles_m.q50 = 1.95; l.p.q90 = 0.02; l.usable.q90 = true; }
  assert.equal(texts(answer(j, NOW))[1], "Not expected to reach Raised");
});

test("daily only after local midnight: the day still running is 'until 09:00'", () => {
  const a = answer(input(24074999615), T("2026-12-22T00:30:00Z"));
  assert.equal(texts(a)[1], "Most likely Raised until 09:00, then Normal");
  assert.deepEqual(a.cards.map((c) => c.label), ["To 09:00", "Today", "Wed"]);
});

test("no hourly forecast: a file older than 9 hours does not speak (greyed), older than 30 hours is not used at all", () => {
  const stale = answer(input(47001), T("2026-12-21T19:30:00Z"));
  assert.equal(stale.speaks, "daily");
  assert.equal(stale.stale, true);
  assert.equal(stale.level.hourly, true);
  const gone = answer(input(47001), T("2026-12-22T17:00:00Z"));
  assert.equal(gone.level.hourly, false);
});

test("forecast held for a sensor fault, the hourly file held too: no state from the faulty readings", () => {
  const i = input(47001, { held: { head: "No daily forecast since 24 Aug 2026", why: "This gauge has read about 1 m too low (a sensor fault).", faulty: true } });
  i.hourly.held = 1; i.hourly.why = "This gauge has read about 1 m too low"; delete i.hourly.fc; delete i.hourly.p;
  const a = answer(i, NOW);
  assert.equal(a.level, null);
  assert.deepEqual(texts(a), ["No forecast since 24 Aug 2026", "This gauge has read about 1 m too low (a sensor fault)."]);
  i.held = { head: "No daily forecast today", why: "No complete set of level readings from this gauge for the latest day." };
  assert.deepEqual(texts(answer(i, NOW)), ["Normal, falling", "No forecast today", "No complete set of level readings from this gauge for the latest day."]);
});

test("the most likely line crossed into a band since the issue: said as a state since then", () => {
  const i = input(47001);
  i.hourly.p = undefined;
  assert.equal(texts(answer(i, NOW))[1], "Most likely reaches Raised around 15:00");
  assert.equal(texts(answer(i, T("2026-12-21T16:00:00Z")))[1], "Most likely Raised since about 15:00");
});

test("forecast held: daily held and no hourly reading: no forecast, and why", () => {
  const a = answer(input(22001, { held: { head: "No daily forecast since 12 Dec 2026", why: "No level reading from this gauge for the latest day." } }), NOW);
  assert.equal(a.speaks, "none");
  assert.deepEqual(texts(a), ["No forecast since 12 Dec 2026", "No level reading from this gauge for the latest day."]);
  assert.deepEqual(a.cards, []);
});

test("forecast held: daily held, hourly fresh: the hourly speaks, and there are no day cards", () => {
  const a = answer(input(47001, { leads: [], held: { head: "No daily forecast today", why: "x" } }), NOW);
  assert.equal(a.speaks, "hourly");
  assert.equal(a.dailyHeld, true);
  assert.deepEqual(a.cards, []);
  assert.equal(texts(a)[0], "Normal, rising");
});

test("forecast held: the hourly file held, the daily forecast speaks from the newest reading", () => {
  const i = input(47001);
  i.hourly = { ...i.hourly, held: 1, why: "Readings look faulty.", fc: undefined, p: undefined, wmax: undefined, first: undefined };
  const a = answer(i, NOW);
  assert.equal(a.speaks, "daily");
  assert.equal(a.level.hourly, true);
  assert.equal(texts(a)[0], "Normal, falling");
});

test("the forecast peak's time has passed since the issue: said in the past", () => {
  const i = input(47001);
  i.hourly.first = null;
  const a = answer(i, T("2026-12-21T18:59:00Z"));
  assert.equal(texts(a)[2], "Highest in the next 24 h: most likely 1.98 m (1.72 to 2.42 m)");
  const f = i.hourly.fc; const top = Math.max(...f.m); const k = f.m.indexOf(top);
  [f.m[2], f.m[k]] = [top + 5, f.m[2]];
  const b = answer(i, T("2026-12-21T18:59:00Z"));
  assert.match(texts(b)[2], /^Most likely peaked at 1.98 m \(/);
  assert.equal(b.high, null);
});

test("Raised or High heights missing: no band words beyond what is known", () => {
  const none = answer(input(47001, { thr: [null, null, null] }), NOW);
  assert.deepEqual(texts(none).slice(0, 1), ["1.48 m, rising"]);
  assert.equal(none.lines.length, 2);
  assert.equal(none.level.band, null);
  assert.ok(none.cards.every((c) => c.band === null));
  assert.equal(bandOf(3.0, [1.68, 2.026, null]), 2);
  assert.equal(bandOf(1.0, [null, 2, 3]), null);
});

test("BST and GMT: times are UK local; 'tonight' from 18:00 for a time still to come", () => {
  const now = T("2026-07-01T15:00:00Z");
  assert.equal(atText(T("2026-07-01T17:00:00Z"), now), "18:00 tonight");
  assert.equal(atText(T("2026-07-01T16:00:00Z"), now), "17:00");
  assert.equal(atText(T("2026-07-01T23:00:00Z"), now), "00:00 tomorrow");
  assert.equal(atText(T("2026-07-01T10:00:00Z"), now), "11:00");
  assert.equal(atText(T("2026-06-30T20:00:00Z"), now), "21:00 yesterday");
  assert.equal(atText(T("2026-07-03T08:00:00Z"), now), "09:00 Fri");
  const w = T("2026-12-21T11:20:00Z");
  assert.equal(atText(T("2026-12-21T18:00:00Z"), w), "18:00 tonight");
  assert.equal(atText(T("2026-12-21T09:00:00Z"), w), "09:00");
  assert.equal(atText(T("2026-12-22T00:00:00Z"), w), "00:00 tomorrow");
});

test("a BST hourly issue: the chance's time in BST", () => {
  const i = input(47001);
  const shiftH = (iso, h) => new Date(T(iso) + h * 3600e3).toISOString().slice(0, 16) + "Z";
  const d = T("2026-07-01T10:00:00Z") - T("2026-12-21T10:00:00Z");
  const h = i.hourly;
  h.issue = shiftH(h.issue, d / 3600e3); h.made = shiftH(h.made, d / 3600e3);
  h.obs.t0 = shiftH(h.obs.t0, d / 3600e3); h.fc.t0 = shiftH(h.fc.t0, d / 3600e3);
  i.leads = []; i.daily = { m: null, observedTo: "2026-07-01T09:00:00Z" };
  const a = answer(i, T("2026-07-01T11:20:00Z"), "by");
  assert.deepEqual(texts(a).slice(1), ["Could reach High by 21:00 tonight", "Highest in the next 24 h: most likely 1.98 m (1.72 to 2.42 m)"]);
});

test("the hour a band becomes 30% likely, and when the next hourly files are due", () => {
  assert.equal(firstHour({ "6": [0.74, 0.07, 0], "12": [0.96, 0.45, 0.01], "24": [0.97, 0.49, 0.01] }, 1), 10);
  assert.equal(firstHour({ "6": [0.74, 0.07, 0], "12": [0.96, 0.45, 0.01], "24": [0.97, 0.49, 0.01] }, 0), 3);
  assert.equal(firstHour({ "6": [0.1, 0, 0], "12": [0.2, 0, 0], "24": [0.25, 0, 0] }, 0), null);
  assert.equal(new Date(nextHourlyAt("2026-12-21T10:00Z")).toISOString(), "2026-12-21T17:00:00.000Z");
  assert.equal(new Date(nextHourlyAt("2026-12-21T16:00Z")).toISOString(), "2026-12-21T23:30:00.000Z");
});

test("the highest in the next 24 hours is the model's 24-hour maximum, with no time; without it the line's own peak and time", () => {
  const i = input(47001);
  i.hourly.wmax["24"] = [1750, 2110, 2600];
  const a = answer(i, NOW);
  assert.deepEqual([a.high.m, a.high.lo, a.high.hi], [2.11, 1.75, 2.6]);
  assert.equal(a.high.to - a.high.from, 24 * 3600e3);
  assert.equal(texts(a)[1], "Most likely reaches High within 24 hours");
  assert.equal(texts(a)[2], "Highest in the next 24 h: most likely 2.11 m (1.75 to 2.60 m)");
  delete i.hourly.wmax;
  const b = answer(i, NOW);
  assert.equal(b.high, null);
  assert.match(texts(b)[2], /^Peak most likely 1\.\d\d m around 21:00 tonight · could be /);
});

test("the highest in the next 24 hours is left out of the status when the river is only falling", () => {
  assert.equal(answer(input(33033), NOW).high, null);
  assert.equal(answer(input(47001), T("2026-12-21T19:30:00Z")).high, null);
});

test("a line still climbing after 24 hours: the 24-hour highest beside the state, the later peak with its own time", () => {
  const i = input(47001);
  i.hourly.fc.m[40] = 2500; i.hourly.fc.hi50[40] = 2600; i.hourly.fc.hi90[40] = 2900;
  const a = answer(i, NOW);
  assert.equal(a.high.m, 1.979);
  assert.match(texts(a)[2], /^Peak most likely 2\.50 m around 03:00 Wed/);
  // tidal gauges
  i.hourly.wmax["24"] = [2400, 2600, 2900];
  assert.equal(texts(answer(i, NOW))[2], "Highest in the next 24 h: most likely 2.60 m (2.40 to 2.90 m)");
});
