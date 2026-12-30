import { test } from "node:test";
import assert from "node:assert/strict";
import { aheadText, boundsText, chanceInside, chanceText, givesChances, hourWords, hoursInside, nowText, offRange, runTexts, stepOf } from "../src/lib/windows.ts";
import { decodeShare, encodeShare, isWindow, sanitize } from "../src/lib/mine.ts";

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b} ± ${tol}`);
const Q = [1000, 1100, 1200, 1400, 1800];

test("chance: the file's own points come back exactly", () => {
  near(chanceInside(Q, 1100, 1400), 0.5);
  near(chanceInside(Q, 1000, 1800), 0.9);
  near(chanceInside(Q, null, 1200), 0.5);
  near(chanceInside(Q, 1800, null), 0.05);
  near(chanceInside(Q, 1100, 1300), 0.375);
});

test("chance: a flat distribution to rounding, a normal one to 4.5 points", () => {
  const flat = [5, 25, 50, 75, 95];
  for (const [a, b] of [[10, 30], [40, 60], [5, 95], [33, 34]]) near(chanceInside(flat, a, b), (b - a) / 100);
  const z = [-1.644854, -0.67449, 0, 0.67449, 1.644854];
  const phi = (x) => { let s = 0; const n = 4000, d = (x + 8) / n; for (let i = 0; i < n; i++) s += Math.exp(-((-8 + (i + 0.5) * d) ** 2) / 2) * d; return s / Math.sqrt(2 * Math.PI); };
  for (let a = -3; a < 3; a += 0.37) for (const w of [0.3, 0.9, 2, 4]) near(chanceInside(z, a, a + w), phi(a + w) - phi(a), 0.045);
});

test("chance: open sides, everything, and the two sides of a height", () => {
  assert.equal(chanceInside(Q, null, null), 1);
  assert.equal(chanceInside(Q, -10000, 60000), 1);
  for (const x of [700, 1000, 1050, 1333, 1800, 2300, 9999]) near(chanceInside(Q, null, x) + chanceInside(Q, x, null), 1);
  assert.equal(chanceInside(Q, null, 100), 0);
  assert.equal(chanceInside(Q, 9999, null), 0);
  near(chanceInside(Q, null, 800), 0);
  near(chanceInside(Q, 2600, null), 0);
  near(chanceInside(Q, 2200, null), 0.025);
});

test("chance: widening a window never lowers it, over many shapes", () => {
  let seed = 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 2000; k++) {
    const q = Array.from({ length: 5 }, () => Math.round(rnd() * 40)).sort((a, b) => a - b);
    const e = Array.from({ length: 4 }, () => Math.round(rnd() * 60) - 10).sort((a, b) => a - b);
    const inner = chanceInside(q, e[1], e[2]), outer = chanceInside(q, e[0], e[3]);
    assert.ok(inner >= 0 && outer <= 1 && outer >= inner - 1e-12, `${q} ${e}: ${inner} ${outer}`);
    assert.ok(chanceInside(q, null, e[2]) >= inner - 1e-12 && chanceInside(q, e[1], null) >= inner - 1e-12);
  }
});

test("chance: points that fall together, and input that makes no sense", () => {
  const same = [500, 500, 500, 500, 500];
  assert.equal(chanceInside(same, 400, 600), 1);
  assert.equal(chanceInside(same, 500, 600), 1);
  assert.equal(chanceInside(same, 400, 500), 1);
  assert.equal(chanceInside(same, 501, 600), 0);
  assert.equal(chanceInside(same, null, 499), 0);
  near(chanceInside([400, 500, 500, 500, 600], 500, 500), 0.5);
  assert.equal(chanceInside(Q, 1400, 1100), null);
  assert.equal(chanceInside(Q, NaN, 1100), null);
  assert.equal(chanceInside([1, 2, null, 4, 5], 1, 2), null);
  assert.equal(chanceInside([1, 2, 3], 1, 2), null);
});

const file = (m, extra = {}) => ({
  schema: "1.1", id: 1, issue: "2026-12-25T04:00Z", made: "2026-12-25T04:50:00Z", held: 0, why: null, thr: [2000, 3000, 4000], now: m[0],
  obs: { t0: "2026-12-25T04:00Z", l: [m[0]] },
  fc: { t0: "2026-12-25T05:00Z", rain_h: 4, m, lo50: m.map((v) => v - 50), hi50: m.map((v) => v + 50), lo90: m.map((v) => v - 150), hi90: m.map((v) => v + 150) },
  p: { 6: [0, 0, 0], 12: [0, 0, 0], 24: [0, 0, 0] }, ...extra,
});
const T0 = Date.parse("2026-12-25T05:00Z"), H = 3600e3;
const W = { lo: 0.4, hi: 0.75 };

test("hours: from the hour asked for, with where the rain forecast ends", () => {
  const hs = hoursInside(file([100, 300, 500, 580, 580, 700, 900, 1100]), W, T0 + H);
  assert.equal(hs.length, 7);
  assert.equal(hs[0].t, T0 + H);
  assert.deepEqual(hs.map((h) => h.rain), [true, true, true, false, false, false, false]);
  near(hs[2].p, chanceInside([430, 530, 580, 630, 730], 400, 750));
  assert.equal(hoursInside(file([1, 2]), W, T0 + 9 * H), null);
});

test("hours: no chances where the file has none to vouch for them", () => {
  const f = file([500, 500]);
  assert.equal(givesChances(f), true);
  assert.equal(hoursInside({ ...f, p: undefined }, W, T0), null);
  assert.equal(hoursInside({ ...f, held: 1, fc: undefined, p: undefined }, W, T0), null);
  assert.equal(hoursInside(null, W, T0), null);
});

test("words: steps on the figure the reader sees, chances open at both ends", () => {
  assert.deepEqual([0, 0.27, 0.28, 0.47, 0.48, 0.77, 0.78, 1].map(stepOf), [0, 0, 1, 1, 2, 2, 3, 3]);
  assert.deepEqual([0, 0.049, 0.05, 0.36, 0.974, 0.976, 1].map(chanceText), ["under 5%", "under 5%", "about 5%", "about 35%", "about 95%", "over 95%", "over 95%"]);
  const hs = [0.01, 0.2, 0.72, 0.8, 0.79, 0.76, 0.99].map((p, i) => ({ t: T0 + i * H, p, rain: true }));
  assert.equal(hourWords(hs[2]), "Fri 07:00: likely, about 70%");
  assert.deepEqual(runTexts(hs), ["Fri 05:00–06:00: unlikely (up to 20%)", "Fri 07:00: likely (about 70%)", "Fri 08:00–09:00: very likely (about 80%)",
    "Fri 10:00: likely (about 75%)", "Fri 11:00: very likely (over 95%)"]);
});

test("words: one line of single hours", () => {
  const line = (ps, from = 0) => aheadText(ps.map((p, i) => ({ t: T0 + (from + i) * H, p, rain: true })));
  assert.equal(line([0.1, 0.5, 0.9, 0.6, 0.2]), "Most likely inside: Fri 06:00–08:00");
  assert.equal(line([0.9, 0.9, 0.2]), "Most likely inside: until Fri 06:00");
  assert.equal(aheadText([0.9, 0.9, 0.2].map((p, i) => ({ t: T0 + i * H, p, rain: true })), true), "Most likely inside: Fri 05:00–06:00");
  assert.equal(line([0.1, 0.9, 0.1]), "Most likely inside: Fri 06:00");
  assert.equal(line([0.9, 0.9, 0.9], 18), "Most likely inside: to Sat 01:00");
  assert.equal(line([0.1, 0.9, 0.9, 0.9], 17), "Most likely inside: Fri 23:00–Sat 01:00");
  assert.equal(line([0, 0.9, 0, 0.9, 0, 0.9, 0, 0.9]), "Most likely inside: Fri 06:00, Fri 08:00 and 2 more");
  assert.equal(line([0.1, 0.36, 0.2]), "Highest chance: Fri 06:00, about 35%");
  assert.equal(line([0.01, 0.02]), "Under 5% at every hour to Fri 06:00");
});

test("words: now is a recent reading, an older one has its time; the window's edges", () => {
  assert.equal(nowText(W, { m: 0.4, t: T0 }, T0 + 2 * H), "Inside now");
  assert.equal(nowText(W, { m: 0.76, t: T0 }, T0 + H), "Outside now");
  assert.equal(nowText({ lo: null, hi: 1.2 }, { m: -0.1, t: T0 }, T0 + 5 * H), "Inside at Fri 05:00");
  assert.equal(nowText(W, null, T0), null);
  assert.deepEqual([W, { lo: null, hi: 1.2 }, { lo: 0.955, hi: null }].map(boundsText), ["0.40–0.75 m", "below 1.20 m", "above 0.955 m"]);
});

test("a reading outside the forecast's 9 in 10 range for its hour is told", () => {
  const f = file([500, 500, 500]);
  assert.equal(offRange(f, { m: 0.7, t: T0 + H }), "above");
  assert.equal(offRange(f, { m: 0.3, t: T0 + H / 4 }), "below");
  assert.equal(offRange(f, { m: 0.66, t: T0 }), null);
  assert.equal(offRange(f, { m: 0.9, t: T0 - H }), null);
  assert.equal(offRange(f, null), null);
});

// OLD_*: text and a link saved before windows existed.
const OLD_STORED = '{"gauges":[54001,12488330927],"levels":{"54001":[{"m":4.2,"note":"Road shuts"},{"m":0.955,"note":"Café – wall"}],"12488330927":[{"m":-0.1,"note":""}]}}';
const OLD_LINK = "eyJ2IjoxLCJnIjpbNTQwMDEsMTI0ODgzMzA5MjddLCJsIjp7IjU0MDAxIjpbWzQuMiwiUm9hZCBzaHV0cyJdLFswLjk1NSwiQ2Fmw6kg4oCTIHdhbGwiXV0sIjEyNDg4MzMwOTI3IjpbWy0wLjEsIiJdXX19";

test("saved before windows: the list, the link in and the link out are as they were", () => {
  const m = sanitize(JSON.parse(OLD_STORED));
  assert.equal(JSON.stringify(m), OLD_STORED);
  assert.deepEqual(decodeShare(`#${OLD_LINK}`), m);
  assert.equal(encodeShare(m), OLD_LINK);
});

test("windows: kept and shared beside heights, open sides and all", () => {
  const m = { gauges: [7], levels: { 7: [{ m: 1.5, note: "Step" }, { lo: 0.4, hi: 0.75, note: "Mine" }, { lo: null, hi: 1.2, note: "" }, { lo: 0.9, hi: null, note: "é" }] } };
  assert.deepEqual(sanitize(JSON.parse(JSON.stringify(m))), m);
  assert.deepEqual(decodeShare(encodeShare(m)), m);
  assert.deepEqual(m.levels[7].map(isWindow), [false, true, true, true]);
});

test("windows: what makes no sense is put right or dropped, never opened up", () => {
  const one = (l) => sanitize({ gauges: [7], levels: { 7: [l] } }).levels[7]?.[0];
  assert.deepEqual(one({ lo: 0.75, hi: 0.4, note: "x" }), { lo: 0.4, hi: 0.75, note: "x" });
  assert.deepEqual(one({ lo: 0.4, hi: 0.4, note: "" }), { m: 0.4, note: "" });
  for (const bad of [{ lo: null, hi: null }, {}, { lo: "0.4", hi: 1 }, { lo: 0.4, hi: 999 }, { lo: NaN, hi: 1 }, null, 3]) assert.equal(one(bad), undefined);
  assert.equal(sanitize({ gauges: [7], levels: { 7: Array(9).fill({ lo: 1, hi: 2, note: "" }) } }).levels[7].length, 6);
});
