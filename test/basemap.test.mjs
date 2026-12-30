import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import { ownTile, pageColour, slimStyle } from "../src/components/map/basemap.ts";
import { lineSet, tiler } from "../src/lib/riverlines.ts";
import { sameMarks } from "../src/lib/gaugestate.ts";

test("names lose the other script, roads fade close in, nothing else changes", () => {
  const plain = ["coalesce", ["get", "name_en"], ["get", "name"]];
  const label = { id: "a", type: "symbol", source: "s", "source-layer": "place", layout: { "text-size": 9, "text-field": ["case", ["has", "name:nonlatin"], ["concat", ["get", "name:latin"], "\n", ["get", "name:nonlatin"]], plain] } };
  const ref = { id: "b", type: "symbol", source: "s", "source-layer": "transportation_name", layout: { "text-field": ["to-string", ["get", "ref"]] } };
  const road = { id: "c", type: "line", source: "s", "source-layer": "transportation", layout: { "line-join": "round" }, paint: { "line-color": "red", "line-opacity": 0.9 } };
  const zoomed = { ...road, id: "d", layout: undefined, paint: { "line-opacity": ["interpolate", ["linear"], ["zoom"], 5, 0, 6, 1] } };
  const water = { id: "w", type: "fill", source: "s", "source-layer": "water" };
  const out = slimStyle({ version: 8, sources: {}, layers: [label, ref, road, zoomed, water] });
  assert.ok(!JSON.stringify(out.layers[0].layout["text-field"][2]).includes("nonlatin"));
  assert.deepEqual(out.layers[0].layout["text-field"][3], plain);
  assert.deepEqual(out.layers[1], ref);
  assert.deepEqual(out.layers[2].paint["line-opacity"], ["interpolate", ["linear"], ["zoom"], 7, 0.9, 8, 0.9 * 0.55]);
  assert.equal(out.layers[2].paint["line-color"], "red");
  assert.deepEqual(out.layers[3].paint, zoomed.paint);
  assert.deepEqual(out.layers[4], water);
});

test("the page's colour is the box's, not a layer; plain ends where they cannot be seen; built-up land has no outline", () => {
  const line = (id, layer, paint = {}) => ({ id, type: "line", source: "s", "source-layer": layer, layout: { "line-cap": "round", "line-join": "round" }, paint });
  const bg = { id: "background", type: "background", paint: { "background-color": "rgb(1,2,3)" } };
  const s = { version: 8, sources: {}, layers: [bg, { id: "landuse_residential", type: "fill", source: "s", "source-layer": "landuse", paint: { "fill-color": "red" } },
    line("highway_motorway_subtle", "transportation"), line("highway_major_subtle", "transportation"), line("b", "boundary"), line("dashed", "boundary", { "line-dasharray": [2, 2] })] };
  assert.equal(pageColour(s), "rgb(1,2,3)");
  const [home, motorway, major, border, dashed] = slimStyle(s).layers;
  assert.deepEqual(home.paint, { "fill-color": "red", "fill-antialias": false });
  for (const l of [motorway, border]) assert.deepEqual(l.layout, { "line-cap": ["step", ["zoom"], "square", 8, "round"], "line-join": ["step", ["zoom"], "miter", 8, "round"] });
  assert.deepEqual(major.layout, { "line-cap": "square", "line-join": "miter" });
  assert.deepEqual(dashed, s.layers[5]);
  const odd = { ...s, layers: [{ ...bg, paint: { "background-color": ["interpolate", ["linear"], ["zoom"], 0, "red", 9, "blue"] } }] };
  assert.equal(pageColour(odd), null);
  assert.equal(slimStyle(odd).layers.length, 1);
});

test("every far-out tile the map is sent to is there; the rest stay OpenFreeMap's", () => {
  const at = (z, x, y) => `https://tiles.openfreemap.org/planet/20261220_080001_pt/${z}/${x}/${y}.pbf`;
  let own = 0;
  for (let z = 0; z <= 8; z++) for (let x = 0; x < 2 ** z; x++) for (let y = 0; y < 2 ** z; y++) {
    const u = ownTile(at(z, x, y), "http://h");
    if (u === at(z, x, y)) continue;
    own++;
    assert.ok(fs.existsSync(new URL(`../public${u.slice("http://h".length)}`, import.meta.url)), u);
  }
  assert.equal(own, 52);
  assert.equal(ownTile("https://tiles.openfreemap.org/styles/dark", "http://h"), "https://tiles.openfreemap.org/styles/dark");
});

test("the river lines: the gauges' bands weighted, the one that is known, else the fitted level", () => {
  const c = [-200000, 5200000, 1000, 1000];
  const level = lineSet({ features: [{ properties: { u: 1, d: 2, w: 0.75 }, c }, { properties: { u: 1, d: 9, w: 0.5 }, c }, { properties: { u: 8, d: 9, w: 0.5 }, c }, { properties: { u: 8, d: 9, w: 0.5 }, c }] },
    { features: [{ properties: { g: 2, s: "u" }, c }, { properties: { g: 9, s: "d" }, c }] }, [0, 0, 2, -1]);
  const p = (b) => level(new Map(b)).features.map((f) => [f.properties.n, f.properties.e]);
  assert.deepEqual(p([[1, 3], [2, 0]]), [[2, 0], [3, 0], [2, 1], [-1, 0], [0, undefined], [-1, undefined]]);
  assert.deepEqual(p([[2, 1]]), [[1, 0], [0, 1], [2, 1], [-1, 0], [1, undefined], [-1, undefined]]);
  const fc = level(new Map([[2, 1]]));
  assert.deepEqual(fc.features[0].geometry.coordinates, [[-2, 52], [-1.99, 52.01]]);
  const tile = tiler(fc), l = new VectorTile(new PbfReader(new Uint8Array(tile(5, 15, 10)))).layers.l;
  assert.equal(l.length, 6);
  assert.deepEqual({ ...l.feature(0).properties }, { u: 1, d: 2, n: 1, e: 0 });
  assert.equal(tile(5, 0, 0).byteLength, 0);
});

test("the same marks: bands and moves count, times do not", () => {
  const st = (o) => ({ now: 1, up: 0, at: null, day: null, fall: null, hourly: true, ...o });
  const a = new Map([[1, st({ up: 2, at: 5 })], [2, st({})]]);
  assert.ok(sameMarks(a, new Map([[1, st({ up: 2, at: 9 })], [2, st({ hourly: false })]])));
  assert.ok(!sameMarks(a, new Map([[1, st({ up: 2 })], [2, st({ fall: 0 })]])));
  assert.ok(!sameMarks(a, new Map([[1, st({ up: 2 })]])));
});
