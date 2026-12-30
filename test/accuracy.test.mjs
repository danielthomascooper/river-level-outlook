import { test } from "node:test";
import assert from "node:assert/strict";
import { blockOf, risesOf } from "../src/lib/accuracy.ts";

const r = (h, f) => ({ hit_rate: h, false_alarm_ratio: f });
const cell = (lead, threshold, usable = true, rise = true) => ({
  lead, threshold, usable, band30: r(0.9, 0.13), band50: r(0.87, 0.08),
  ...(rise ? { rise: { events: 100 * lead, band30: r(0.7, 0.36), band50: r(0.6, 0.25) } } : {}),
});
const grid = (rise = true) => [1, 2, 3].flatMap((l) => ["q90", "q95", "q99"].map((q) => cell(l, q, q !== "q99" || l === 1, rise)));

function allThere(b) {
  for (const t of ["likely", "either"]) {
    for (const q of b.rows) for (const l of b.leads) assert.ok(b.at(q, l, t), `${q} ${l} ${t}`);
    for (const p of b.partial) for (const l of p.leads) assert.ok(b.at(p.q, l, t), `${p.q} ${l} ${t}`);
  }
}

test("rises: the figures are those of rivers below the level; a level shown on some days only is kept out of the table", () => {
  const b = blockOf(grid());
  assert.equal(b.basis, "rise");
  assert.deepEqual(b.rows, ["q90", "q95"]);
  assert.deepEqual(b.partial, [{ q: "q99", leads: [1] }]);
  assert.deepEqual(b.at("q90", 1, "likely"), { caught: 0.6, false: 0.25 });
  assert.deepEqual(b.at("q90", 1, "either"), { caught: 0.7, false: 0.36 });
  assert.equal(b.at("q99", 2, "likely"), null);
  allThere(b);
});

test("no rise figures (the group fell back to the older model): the all-days figures, on their own basis", () => {
  const b = blockOf(grid(false));
  assert.equal(b.basis, "all");
  assert.deepEqual(b.at("q90", 1, "likely"), { caught: 0.87, false: 0.08 });
  assert.equal(risesOf(grid(false), "q90"), null);
  allThere(b);
});

test("rise figures missing or null in one shown cell: the whole group is on the all-days basis, never a mix", () => {
  const some = grid(); delete some[0].rise;
  assert.equal(blockOf(some).basis, "all");
  const nul = grid(); nul[0].rise.band50.hit_rate = null;
  assert.equal(blockOf(nul).basis, "all");
  assert.deepEqual(blockOf(nul).at("q95", 1, "likely"), { caught: 0.87, false: 0.08 });
  const hidden = grid(); delete hidden.find((c) => !c.usable).rise;
  assert.equal(blockOf(hidden).basis, "rise");
});

test("days with nothing to show are left out, and a group with no figures at all has no block", () => {
  const wales = [cell(1, "q90"), cell(1, "q95"), cell(2, "q90"), cell(2, "q95", false), cell(3, "q90", false)];
  const b = blockOf(wales);
  assert.deepEqual([b.leads, b.rows, b.partial], [[1, 2], ["q90"], [{ q: "q95", leads: [1] }]]);
  assert.equal(blockOf([]), null);
  assert.equal(blockOf(undefined), null);
  assert.equal(blockOf(grid().map((c) => ({ ...c, rise: undefined, band30: r(null, null) }))), null);
});
