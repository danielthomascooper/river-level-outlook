import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { riversIndex } from "../scripts/rivers-index.mjs";
import { nextEntry, riverHow } from "../src/lib/mapnav.ts";
import { findRiver, riverEntries, riverKey, riverOf } from "../src/lib/riverpages.ts";

const read = (f) => JSON.parse(readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8"));
const stations = read("data/v1/stations.json").stations;
const net = { ...read("geo/gauge_net.json").gauges, ...read("geo/gauge_net_more.json").gauges };
const { rivers } = riversIndex(stations, net, read("geo/places.json"));
const entries = riverEntries(rivers);
const S = new Map(stations.map((s) => [s.id, s]));
const pieces = read("geo/rivers.json").features.map((f) => f.properties), ones = read("geo/rivers_one.json").features.map((f) => f.properties);
const key = (id) => { const r = riverOf(entries, id); return r && riverKey(r); };

test("a tapped piece of either Avon near Devizes is on its own river", () => {
  const at = (slug) => new Set(entries.find((e) => e.slug === slug).g);
  const bristol = at("avon-bristol"), hants = at("avon-hampshire");
  const both = pieces.filter((p) => S.get(p.u)?.river === "Avon" && (bristol.has(p.u) || hants.has(p.u)));
  assert.ok(both.length > 40);
  for (const p of both) {
    assert.equal(key(p.u), bristol.has(p.u) ? "avon-bristol" : "avon-hampshire");
    assert.ok(!(bristol.has(p.u) && hants.has(p.d)) && !(hants.has(p.u) && bristol.has(p.d)));
  }
  assert.equal(key(53018), "avon-bristol");
  assert.equal(key(43005), "avon-hampshire");
});

test("the last stretch of a tributary is the tributary's, not the river it joins", () => {
  const last = pieces.find((p) => S.get(p.u)?.river === "Vyrnwy" && S.get(p.d)?.river === "Severn");
  assert.equal(key(last.u), "vyrnwy");
});

test("a stretch with one gauge is on that gauge's river; a river with no page has a key but no address", () => {
  const alone = ones.map((p) => riverOf(entries, p.g)).filter((r) => r && !r.slug);
  assert.ok(alone.length > 100);
  for (const r of alone) { assert.equal(r.g.length, 1); assert.equal(findRiver(entries, riverKey(r)), r); }
  assert.equal(riverOf(entries, 1), null);
});

test("every river has a key of its own, and older index ids still find it", () => {
  assert.equal(new Set(entries.map(riverKey)).size, entries.length);
  for (const e of entries) assert.equal(findRiver(entries, riverKey(e)), e);
  for (const r of rivers) { const e = findRiver(entries, r.id); assert.ok(e && e.g.some((id) => r.g.includes(id)), r.id); }
  assert.equal(findRiver(entries, "bristol-avon").slug, "avon-bristol");
  assert.equal(findRiver(entries, "no-such-river"), null);
});

const AT = "https://x.test/?k=h#7.5/52.1/-2.2";
test("picking a river: in the address, the position and the key kept, one step back to nothing open", () => {
  assert.equal(riverHow(AT), "push");
  const a = nextEntry(AT, {}, { r: "severn", g: null, place: null, q: null }, "push");
  assert.equal(a.url, "/?k=h&r=severn#7.5/52.1/-2.2");
  assert.deepEqual([a.rlo.pushed, a.rlo.clean], [true, true]);
  const at2 = new URL(a.url, AT).href;
  assert.equal(riverHow(at2), "replace");
  const b = nextEntry(at2, a.rlo, { r: "thames", g: null }, "replace");
  assert.equal(b.url, "/?k=h&r=thames#7.5/52.1/-2.2");
  assert.equal(b.rlo.clean, true);
  const c = nextEntry(new URL(b.url, AT).href, b.rlo, { g: 39001 }, "push");
  assert.equal(new URL(c.url, AT).search, "?k=h&r=thames&g=39001");
  assert.deepEqual([c.rlo.pushed, c.rlo.clean], [true, false]);
  const d = nextEntry(new URL(c.url, AT).href, c.rlo, { r: "wey-surrey", g: null }, "replace");
  assert.equal(d.rlo.clean, false);
});

test("a shared link to a river has no step of the page's own behind it", () => {
  const a = nextEntry("https://x.test/?r=thames", {}, { k: "h" }, "replace");
  assert.deepEqual([a.rlo.pushed, a.rlo.clean], [false, false]);
  assert.equal(nextEntry("https://x.test/?r=thames", {}, { r: null }, "replace").url, "/");
});

test("a river over a place: the place is put away, and is one step back", () => {
  const a = nextEntry("https://x.test/", { place: { name: "Oxford" } }, { r: "thames", place: null, q: null }, "push");
  assert.deepEqual([a.rlo.place, a.rlo.clean], [null, false]);
});
