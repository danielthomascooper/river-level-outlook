import { test } from "node:test";
import assert from "node:assert/strict";
import { pathFall } from "../src/lib/hourly.ts";
import { arrowOf, gaugeState, gaugeStates, hourlyRows, keyMatch, keysOf, markOf, markText, panelLists, rowOf, stateWords, whenText, withPath } from "../src/lib/gaugestate.ts";

const T = (iso) => Date.parse(iso);
const DAYS = ["2026-12-21", "2026-12-22", "2026-12-23"];
const NOW = T("2026-12-21T11:30:00Z");
const ISSUE = "2026-12-21T10:00Z";
const summary = (rows, over = {}) => ({ schema: "1.1", issue: ISSUE, made: ISSUE, hours: 72, usable: [1, 1, 0], g: rows, ...over });
const rowF = (id, b, h, n, f, x = 0, p = null) => [id, b, h, b ? 24 : null, n, x, p, f];
const row = (id, b, h, n, x = 0, p) => (p === undefined ? [id, b, h, b ? 24 : null, n, x] : [id, b, h, b ? 24 : null, n, x, p]);
const st = (s, r = null, now = NOW, over = {}) => gaugeState(s, DAYS, r ? hourlyRows(summary([r], over), now)?.get(r[0]) : null, now);

test("the band now is a circle; Normal and unknown are grey dots", () => {
  const x = st([22, 22, 22, 0]);
  assert.equal(x.now, 2); assert.equal(x.up, 0); assert.equal(x.fall, null); assert.equal(x.hourly, false);
  assert.deepEqual(markOf(x), { b: 2, up: 0, fall: null });
  assert.equal(arrowOf(x), 0);
  assert.equal(markText(markOf(x)), "High");
  assert.deepEqual(stateWords(x, NOW), { main: "High now", band: 2, sub: "" });
  assert.deepEqual(markOf(st([12, 12, 12, 0])), { b: 1, up: 0, fall: null });
  assert.deepEqual(markOf(st([32, 32, 32, 0])), { b: 3, up: 0, fall: null });
  const q = st([0, 0, 0, 0]);
  assert.deepEqual(markOf(q), { b: 0, up: 0, fall: null });
  assert.deepEqual(stateWords(q, NOW), { main: "Normal", band: 0, sub: "" });
  const u = st([-1, -1, -1, -1]);
  assert.equal(u.now, null); assert.equal(arrowOf(u), 0);
  assert.equal(markText(markOf(u)), "no reading");
  assert.deepEqual(stateWords(u, NOW), { main: "No reading", band: 0, sub: "" });
});

test("up, hourly: the band 30%+ likely within 24 hours, with its hour; drawn in the band it rises to", () => {
  const x = st([0, 0, 0, 0], row(1, 2, 10, 0));
  assert.equal(x.hourly, true); assert.equal(x.now, 0); assert.equal(x.up, 2);
  assert.equal(x.at, T("2026-12-21T20:00:00Z"));
  assert.equal(arrowOf(x), 2);
  assert.equal(markText(markOf(x)), "Normal, rising to High");
  assert.deepEqual(stateWords(x, NOW, "by"), { main: "High by 20:00", band: 2, sub: "Normal now" });
  assert.equal(stateWords(st([0, 0, 0, 0], row(1, 1, 20, 0)), NOW, "by").main, "Raised by 06:00 Tue");
  assert.deepEqual(markOf(st([12, 0, 0, 0], row(1, 2, 6, 1))), { b: 1, up: 2, fall: null });
  assert.deepEqual(markOf(st([22, 0, 0, 0], rowF(1, 0, null, 1, [0, 9]))), { b: 1, up: 0, fall: 0 });
});

test("the wording of an hourly rise (RISE_WORDING): tiered by the band's 24-hour chance from the summary, no hour", () => {
  assert.equal(stateWords(st([0, 0, 0, 0], row(1, 2, 10, 0, 0, 0.62)), NOW).main, "High likely within 24 h");
  assert.equal(stateWords(st([0, 0, 0, 0], row(1, 2, 10, 0, 0, 0.5)), NOW).main, "High likely within 24 h");
  assert.equal(stateWords(st([0, 0, 0, 0], row(1, 2, 10, 0, 0, 0.49)), NOW).main, "High likely within 24 h");
  assert.equal(stateWords(st([0, 0, 0, 0], row(1, 2, 10, 0, 0, 0.47)), NOW).main, "High possible within 24 h");
  const old = st([0, 0, 0, 0], row(1, 2, 10, 0));
  assert.equal(old.p, null);
  assert.deepEqual(stateWords(old, NOW), { main: "High possible within 24 h", band: 2, sub: "Normal now" });
  assert.equal(stateWords(old, NOW, "within").main, "High within 24 h");
  assert.equal(stateWords(old, NOW, "by").main, "High by 20:00");
  const x = st([0, 0, 0, 0], row(1, 2, 10, 0, 0, 0.62));
  assert.equal(x.up, 2); assert.equal(x.at, T("2026-12-21T20:00:00Z")); assert.equal(x.p, 0.62);
  assert.equal(stateWords(st([0, 0, 22, 0]), NOW).main, "High likely Tue");
});

test("a time that has passed is never said, and sorts after the times still to come", () => {
  const x = st([0, 0, 0, 0], row(1, 2, 1, 0));
  assert.equal(x.up, 2);
  assert.deepEqual(stateWords(x, NOW, "by"), { main: "High", band: 2, sub: "Normal now" });
  assert.equal(stateWords(x, NOW, "within").main, "High within 24 h");
  const gauges = [{ id: 1, lat: 50.5, lon: -4.2 }, { id: 2, lat: 50.5, lon: -4.2 }];
  const states = new Map([[1, x], [2, st([0, 0, 0, 0], row(2, 1, 12, 0))]]);
  assert.deepEqual(panelLists(gauges, states, [-5, 50, -3.5, 51], [-4.2, 50.5], NOW).rising.map((g) => g.id), [2, 1]);
});

test("up, daily: 50%+ on a water day that begins within 24 hours, only for bands the hourly summary does not speak for", () => {
  const x = st([0, 0, 22, 0]);
  assert.equal(x.up, 2); assert.equal(x.day, "2026-12-22"); assert.equal(x.at, null);
  assert.deepEqual(stateWords(x, NOW), { main: "High likely Tue", band: 2, sub: "Normal now" });
  assert.deepEqual(stateWords(st([0, 12, 0, 0]), NOW).main, "Raised likely today");
  assert.equal(st([0, 0, 0, 22]).up, 0);
  assert.equal(st([0, 21, 31, 0]).up, 0);
  assert.equal(st([12, 22, 0, 0]).up, 2);
  assert.equal(st([22, 22, 12, 0]).up, 0);
  assert.equal(st([0, 22, 0, 0], row(1, 0, null, 0)).up, 0);
  const v = st([0, 32, 0, 0], row(1, 2, 10, 0));
  assert.equal(v.up, 2); assert.equal(v.day, null); assert.equal(v.at, T("2026-12-21T20:00:00Z"));
  assert.equal(st([22, 32, 0, 0], row(1, 0, null, 2)).up, 0);
  assert.equal(st([0, 0, 32, 0], row(1, 2, 10, 0)).up, 3);
  assert.equal(st([0, 0, 0, 32], row(1, 2, 10, 0)).up, 2);
});

test("a chance the data marks not usable is never used", () => {
  assert.equal(st([0, 0, 0, 0], row(1, 3, 12, 0)).up, 0);
  assert.equal(st([0, 0, 0, 0], row(1, 2, 12, 0), NOW, { usable: [1, 0, 0] }).up, 0);
  assert.equal(st([0, 0, 22, 0], row(1, 2, 12, 0), NOW, { usable: [1, 0, 0] }).up, 2);
  assert.equal(st([0, -1, -1, -1]).up, 0);
});

test("fall, no hourly forecast: above Normal, not rising, and the next water day most likely in a lower band, to that band", () => {
  const x = st([22, 22, 12, 0]);
  assert.equal(x.fall, 1); assert.equal(arrowOf(x), 11);
  assert.equal(markText(markOf(x)), "High, falling to Raised");
  assert.deepEqual(stateWords(x, NOW), { main: "High now", band: 2, sub: "" });
  assert.equal(st([22, 22, 11, 0]).fall, 0);
  assert.equal(st([22, 22, 21, 0]).fall, 1);
  assert.equal(st([32, 32, 21, 0]).fall, 1);
  assert.equal(st([22, 22, 22, 0]).fall, null);
  assert.equal(st([22, 0, 32, 0]).fall, null);
  assert.equal(st([12, 0, 0, 0]).fall, 0);
  assert.equal(arrowOf(st([12, 0, 0, 0])), 10);
  assert.equal(st([22, 0, -1, -1]).fall, null);
  assert.equal(st([0, 0, 0, 0]).fall, null);
  assert.equal(st([12, 22, 0, 0]).fall, null);
  assert.equal(whenText(x, NOW), "Tue");
});

test("fall, no hourly forecast: between 09:00 UTC and the new daily issue the old issue's day does not move on", () => {
  const before = T("2026-12-22T08:50:00Z"), after = T("2026-12-22T09:10:00Z");
  assert.equal(st([22, 22, 22, 12], null, before).fall, null);
  assert.equal(st([22, 22, 22, 12], null, after).fall, null);
  const y = gaugeState([22, 22, 12, 0], ["2026-12-22", "2026-12-23", "2026-12-24"], null, T("2026-12-22T10:15:00Z"));
  assert.equal(y.fall, 1); assert.equal(y.day, "2026-12-23"); assert.equal(whenText(y, T("2026-12-22T10:15:00Z")), "Wed");
  assert.equal(whenText(st([22, 22, 12, 0], null, before), before), "today");
  const z = st([22, 22, 12, 0], null, after);
  assert.equal(z.fall, 1); assert.equal(z.day, "2026-12-22"); assert.equal(whenText(z, after), "today");
  assert.equal(st([22, 22, 12, 0], null, T("2026-12-23T09:10:00Z")).fall, null);
});

test("fall, hourly forecast: only from its most likely line, with the time it crosses; never from the daily forecast", () => {
  const x = st([22, 22, 22, 22], rowF(1, 0, null, 2, [1, 9]));
  assert.equal(x.fall, 1); assert.equal(x.at, T("2026-12-21T19:00:00Z")); assert.equal(x.day, null);
  assert.equal(whenText(x, NOW), "by 19:00");
  assert.equal(whenText(st([0, 0, 0, 0], rowF(1, 0, null, 2, [0, 18])), NOW), "by 04:00 Tue");
  assert.equal(whenText(st([0, 0, 0, 0], rowF(1, 0, null, 2, [1, 1])), NOW), "");
  assert.equal(st([22, 22, 12, 0], rowF(1, 0, null, 2, null)).fall, null);
  assert.equal(st([22, 22, 12, 0], row(1, 0, null, 2)).fall, null);
  assert.equal(st([22, 22, 12, 0], row(1, 0, null, null)).fall, null);
  assert.equal(st([0, 0, 0, 0], rowF(1, 2, 5, 1, [0, 9], 0, 0.4)).fall, null);
  assert.equal(st([22, 22, 12, 0], rowF(1, 0, null, null, null, 1)).fall, 1);
  const sets = summary([row(9, 0, null, 0), rowF(1, 0, null, 2, null)], { sets: { main: 1, added: 1 } });
  assert.equal(gaugeState([22, 22, 12, 0], DAYS, rowOf(sets, 1, NOW), NOW).fall, null);
  assert.equal(gaugeState([22, 22, 12, 0], DAYS, rowOf(undefined, 1, NOW), NOW).fall, null);
  assert.equal(gaugeState([22, 22, 12, 0], DAYS, rowOf(null, 1, NOW), NOW).fall, 1);
  assert.equal(gaugeState([22, 22, 12, 0], DAYS, rowOf(sets, 5, NOW), NOW).fall, 1);
});

const file = (m, now, over = {}) => {
  const l = Array.from({ length: 72 }, (_, i) => m[Math.min(i, m.length - 1)]);
  return { schema: "1.1", id: 1, issue: "2026-12-24T04:00Z", made: "2026-12-24T04:54:00Z", held: 0, why: null, thr: [766, 822, 1027], now,
    obs: { t0: "2026-12-22T05:00Z", l: Array(48).fill(now) }, fc: { t0: "2026-12-24T05:00Z", rain_h: 53, m: l, lo50: l, hi50: l, lo90: l, hi90: l }, ...over };
};

test("Clanfield Brook at Clanfield, 24 Dec 2026, 09:10: the daily forecast says Raised on Friday, the hourly line stays High", () => {
  const now = T("2026-12-24T09:10:00Z"), days = ["2026-12-23", "2026-12-24", "2026-12-25"], s = [22, 22, 22, 12];
  const sum = { ...summary([[1, 0, null, null, 2, 0, null]]), issue: "2026-12-24T04:00Z" };
  const x = gaugeState(s, days, rowOf(sum, 1, now), now);
  assert.equal(x.now, 2); assert.equal(x.fall, null); assert.equal(arrowOf(x), 0);
  const f = file([862, 861, 860, 860, 859, 858, 858, 857, 857, 856, 856, 855, 855, 855, 854, 854, 854, 853, 853, 852, 852, 851, 851, 850, 842, 838], 861);
  assert.equal(withPath(x, f, 2, now).fall, null);
  assert.equal(withPath({ ...x, fall: 1, day: "2026-12-25" }, f, 2, now).fall, null);
});

test("the card's fall is its chart's: the band the line ends the 24 hours in, from the hour it is below for good", () => {
  const now = T("2026-12-24T09:10:00Z"), base = { now: 2, up: 0, at: null, day: null, fall: null, hourly: true };
  const down = [860, 850, 840, 830, 825, 821, 815, 805, 800];
  const x = withPath(base, file(down, 861), 2, now);
  assert.equal(x.fall, 1); assert.equal(x.at, T("2026-12-24T10:00Z")); assert.equal(whenText(x, now), "by 10:00");
  assert.equal(whenText(x, T("2026-12-24T10:20:00Z")), "");
  const flat = (n, v) => Array(n).fill(v);
  assert.deepEqual(pathFall(file([...flat(10, 840), ...flat(5, 800), ...flat(20, 700)], 861), 2), { b: 0, at: T("2026-12-24T20:00Z") });
  assert.equal(pathFall(file([830, 823, 821], 861), 2), null);
  assert.equal(pathFall(file([830, 823, 821, 813], 861), 2), null);
  assert.deepEqual(pathFall(file([830, 823, 821, 812], 861), 2), { b: 1, at: T("2026-12-24T07:00Z") });
  assert.equal(pathFall(file([...flat(5, 830), ...flat(5, 780), 830], 861), 2), null);
  assert.equal(pathFall(file([...flat(24, 830), 700], 861), 2), null);
  assert.equal(withPath(base, file(down, 861), 1, now).fall, null);
  assert.equal(pathFall(file(flat(24, 700), 700), 2), null);
  assert.equal(pathFall(file(down, 861), 0), null);
  assert.equal(withPath({ ...base, now: 1, up: 2, at: now, p: 0.6 }, file(down, 800), 1, now).up, 2);
  const made = withPath({ ...base, now: 1, up: 2, at: now, p: 0.6 }, file(down, 861), 2, now);
  assert.equal(made.up, 0); assert.equal(made.fall, 1);
  const daily = { ...base, fall: 1, day: "2026-12-24" };
  assert.equal(withPath(daily, file(down, 861, { held: 1, fc: undefined }), 2, now), daily);
  assert.equal(withPath(daily, null, 2, now), daily);
  assert.equal(withPath(daily, file(down, 861), 2, T("2026-12-24T14:00:00Z")), daily);
  assert.equal(pathFall(file(down, 861, { thr: [766, 822, null] }), 2), null);
});

test("the key as a filter: a band picks gauges in it or moving to it; arrows pick rising or falling; both must hold", () => {
  const highNow = st([22, 22, 22, 0]), toHigh = st([0, 0, 0, 0], row(1, 2, 10, 0)), highToRaised = st([22, 22, 12, 0]);
  const normal = st([0, 0, 0, 0]), unknown = st([-1, -1, -1, -1]);
  assert.equal(keyMatch(normal, []), true);
  assert.deepEqual([highNow, toHigh, highToRaised, normal].map((x) => keyMatch(x, ["h"])), [true, true, true, false]);
  assert.deepEqual([highNow, toHigh, highToRaised, normal].map((x) => keyMatch(x, ["r"])), [false, false, true, false]);
  assert.deepEqual([highNow, toHigh, highToRaised, normal, unknown].map((x) => keyMatch(x, ["n"])), [false, true, false, true, false]);
  assert.deepEqual([highNow, toHigh, highToRaised].map((x) => keyMatch(x, ["up"])), [false, true, false]);
  assert.deepEqual([highNow, toHigh, highToRaised].map((x) => keyMatch(x, ["h", "dn"])), [false, false, true]);
  assert.deepEqual([highNow, toHigh, highToRaised].map((x) => keyMatch(x, ["up", "dn"])), [false, true, true]);
  assert.deepEqual(keysOf("up,h,zz,n"), ["n", "h", "up"]);
  assert.deepEqual(keysOf(null), []);
});

test("held: a held hourly row or an unknown level leaves the daily state; held daily and hourly is no state", () => {
  const x = st([12, 22, 0, 0], row(1, 0, null, null, 1));
  assert.equal(x.hourly, false); assert.equal(x.now, 1); assert.equal(x.up, 2); assert.equal(x.day, "2026-12-21");
  assert.equal(st([12, 0, 0, 0], row(1, 0, null, null, 0)).hourly, false);
  const h = st([-1, -1, -1, -1]);
  assert.equal(h.now, null); assert.equal(h.up, 0); assert.equal(h.fall, null);
  assert.deepEqual(markOf(st([-1, -1, -1, -1], row(1, 0, null, 2))), { b: 2, up: 0, fall: null });
});

test("no hourly: no row (Welsh gauges), a stale summary, or a row from a set without chances", () => {
  const sum = summary([row(9, 2, 4, 0)]);
  assert.equal(hourlyRows(sum, NOW).get(1), undefined);
  assert.equal(hourlyRows(sum, T("2026-12-21T19:30:00Z")), null);
  assert.equal(hourlyRows(sum, null), null);
  const sets = summary([row(1, 0, null, 0), row(2, 0, null, 0), row(3, 0, null, 0)], { sets: { main: 1, newer: 1, added: 1 } });
  const r = hourlyRows(sets, NOW);
  assert.deepEqual([1, 2, 3].map((id) => r.get(id).chances), [true, true, false]);
  const x = gaugeState([0, 22, 0, 0], DAYS, r.get(3), NOW);
  assert.equal(x.hourly, true); assert.equal(x.up, 0);
  const y = gaugeState([0, 22, 22, 0], DAYS, r.get(3), NOW);
  assert.equal(y.up, 2); assert.equal(y.day, "2026-12-22");
  assert.equal(gaugeState([0, 22, 0, 0], DAYS, r.get(1), NOW).up, 0);
});

test("a day that has closed is not a forecast any more; with no clock the first day has just begun", () => {
  const after = T("2026-12-22T10:00:00Z");
  assert.equal(st([0, 22, 0, 0], null, after).up, 0);
  assert.equal(st([0, 0, 22, 0], null, after).day, "2026-12-22");
  assert.equal(st([0, 0, 0, 22], null, after).day, "2026-12-23");
  assert.equal(st([0, 22, 0, 0], null, null).up, 2);
  assert.equal(st([0, 0, 22, 0], null, null).up, 2);
  assert.equal(st([0, 0, 0, 22], null, null).up, 0);
});

test("the states of every gauge come once per set of files, and the panel's lists follow the view", () => {
  const data = { days: DAYS, gauges: [
    { id: 1, lat: 50.5, lon: -4.2, s: [0, 0, 0, 0] },
    { id: 2, lat: 50.6, lon: -4.1, s: [0, 0, 32, 0] },
    { id: 3, lat: 50.4, lon: -4.3, s: [0, 0, 0, 0] },
    { id: 4, lat: 50.5, lon: -4.0, s: [12, 12, 12, 0] },
    { id: 5, lat: 50.5, lon: -4.25, s: [32, 32, 0, 0] },
    { id: 6, lat: 52.0, lon: -1.0, s: [22, 0, 0, 0] },
    { id: 7, lat: 50.5, lon: -4.2, s: [0, 0, 0, 0] },
  ] };
  const sum = summary([row(1, 2, 10, 0), row(2, 0, null, 0), row(3, 1, 4, 0), row(4, 0, null, 1), rowF(5, 0, null, 3, [0, 20])]);
  const a = gaugeStates(data, sum, NOW);
  assert.equal(gaugeStates(data, sum, NOW + 60e3), a);
  assert.equal(a.get(5).fall, 0);
  const l = panelLists(data.gauges, a, [-5, 50, -3.5, 51], [-4.2, 50.5], NOW);
  assert.deepEqual(l.rising.map((g) => g.id), [3, 1, 2]);
  assert.deepEqual(l.high.map((g) => g.id), [5, 4]);
});
