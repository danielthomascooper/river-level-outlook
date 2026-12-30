import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fresh, parseFloods, STALE_MS } from "../src/lib/official.ts";
import { areaFeatures, detailFiles, DETAIL_ZOOM, filesOf, roughFiles, shapesOf, unpack } from "../src/lib/officialareas.ts";

const at = (f) => new URL(f, import.meta.url), json = (f) => JSON.parse(readFileSync(at(f), "utf8"));
const REAL = parseFloods(json("./fixtures/floods-2026-12-23.json")), LINKS = json("../public/official/areas.json");
const DIR = "../public/official/shapes/", names = readdirSync(at(DIR)).map((f) => f.replace(".json", ""));
const file = (n) => shapesOf(json(`${DIR}${n}.json`));
const m = (code, sev) => ({ code, sev, name: code, since: null, updated: null });
const all = [-10, 49, 3, 56];

test("the files of an area, by its code; none for the sea, tides or groundwater", () => {
  assert.deepEqual(filesOf("061WAF29Chertsey"), { rough: "061o", detail: "061a" });
  assert.deepEqual(filesOf("122FWF712"), { rough: "122o", detail: "122w" });
  for (const c of ["111WATCHXH", "065FWC1602", "054WACDV3C", "061WAG01", "", "constructor", "../x"]) assert.equal(filesOf(c), null);
});

test("nothing is fetched with no message in force, or none for a river; one rough file for the one river alert", () => {
  assert.deepEqual(roughFiles([]), []);
  assert.deepEqual(roughFiles(REAL.filter((x) => !x.code.includes("WAF"))), []);
  assert.deepEqual(roughFiles(REAL), ["061o"]);
  assert.deepEqual(roughFiles([m("122FWF712", 2), m("122WAF943", 3), m("011WAFGB", 3)]), ["011o", "122o"]);
});

test("detail only close in, and only for areas in force in view", () => {
  const rough = file("061o"), [x, y] = rough.get("061WAF29Chertsey").mid, here = [x - .1, y - .1, x + .1, y + .1];
  assert.deepEqual(detailFiles(REAL, rough, here, DETAIL_ZOOM), ["061a"]);
  assert.deepEqual(detailFiles(REAL, rough, here, DETAIL_ZOOM - .1), []);
  assert.deepEqual(detailFiles(REAL, rough, [-3, 54, -2.8, 54.2], 11), []);
  assert.deepEqual(detailFiles(REAL, new Map(), here, 11), []);
});

test("a shape: steps to coordinates, rings closed, its box and its largest piece's middle", () => {
  const s = unpack([[[10000, 500000, 100, 0, 0, 100, -100, 0], [10020, 500020, 10, 0, 0, 10]], [[-5000, 490000, 10, 0, 0, 10]]]);
  assert.deepEqual(s.rings[0][0], [[1, 50], [1.01, 50], [1.01, 50.01], [1, 50.01], [1, 50]]);
  assert.equal(s.rings[0].length, 2);
  assert.deepEqual(s.box, [-.5, 49, 1.01, 50.01]);
  assert.deepEqual(s.mid, [1.005, 50.005]);
});

test("only areas in force are drawn, in detail once it is in; a warning has a point too; no list, no areas", () => {
  const sq = (d) => unpack([[[0, 500000, d, 0, 0, d]]]), rough = new Map([["A", sq(10)], ["B", sq(10)], ["C", sq(10)]]);
  const fc = areaFeatures([m("A", 3), m("B", 1), m("X", 2)], rough, new Map([["B", sq(20)]]), new Set());
  assert.deepEqual(fc.features.map((f) => [f.properties.code, f.properties.s, f.geometry.type]), [["A", 3, "MultiPolygon"], ["B", 1, "MultiPolygon"], ["B", 1, "Point"]]);
  assert.equal(fc.features[1].geometry.coordinates[0][0][1][0], .002);
  assert.deepEqual(areaFeatures([m("B", 1)], rough, new Map(), new Set(["B"])).features.map((f) => f.geometry.type), ["MultiPolygon"]);
  assert.deepEqual(areaFeatures([], rough, new Map(), new Set()).features, []);
  assert.ok(!fresh(0, STALE_MS + 1));
});

test("the site's files: every linked area has a rough and a detailed shape, in England and in the same place", () => {
  assert.ok(names.every((n) => /^\d{3}[oaw]$/.test(n)));
  const got = new Map(names.map((n) => [n, file(n)]));
  let n = 0;
  for (const [name, f] of got) for (const [code, s] of f) {
    const w = filesOf(code);
    assert.ok(w && (w.rough === name || w.detail === name), `${code} in ${name}`);
    assert.ok(s.rings.length && s.rings.flat().every((r) => r.length >= 4), code);
    assert.ok(s.box[0] > all[0] && s.box[1] > all[1] && s.box[2] < all[2] && s.box[3] < all[3], code);
    if (name.endsWith("o")) {
      n++;
      const d = got.get(w.detail).get(code);
      assert.ok(d && s.box.every((v, i) => Math.abs(v - d.box[i]) < .0035), code);
    }
  }
  assert.ok(n > 3000);
  for (const code of Object.keys(LINKS.areas)) assert.ok(got.get(filesOf(code).rough)?.has(code), code);
});
