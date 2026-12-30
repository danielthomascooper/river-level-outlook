import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gaugeDescription, gaugeTitle, riverLabel } from "../src/lib/seo.ts";

const lead = (over = {}) => ({ usable: { q90: true, q95: true, q99: true }, p: { q90: 0.1, q95: 0.1, q99: 0.1 }, ...over });
const L3 = [lead(), lead(), lead()];
const g = (ea_river, river = ea_river, over = {}) => ({ id: 1, name: "Bewdley", ea_river, river, source: "ea", status: "forecast", region: "West Midlands", ...over });

test("river names", () => {
  for (const [ea, own, source, want] of [
    ["River Severn", "Severn", undefined, "River Severn"],
    ["Severn", "Severn", "nrw", "River Severn"],
    ["Taf Fechan", "Taf Fechan", "nrw", "River Taf Fechan"],
    ["Vyrnwy (Efyrnwy)", "Vyrnwy (Efyrnwy)", "nrw", "River Vyrnwy"],
    ["Afon Tanat / River Tanat", "Tanat", undefined, "River Tanat"],
    ["Afon Lwyd", "Afon Lwyd", "nrw", "Afon Lwyd"],
    ["Nant Peris", "Nant Peris", "nrw", "Nant Peris"],
    ["Nant-y-fendrod", "Nant-y-fendrod", "nrw", "Nant-y-fendrod"],
    ["The Ritec", "The Ritec", "nrw", "The Ritec"],
    ["Worthenbury", "Worthenbury", "nrw", "Worthenbury Brook"],
    ["Rothley Brook", "Rothley Brook", undefined, "Rothley Brook"],
    ["Trout Beck", "Trout Beck", "ea", "Trout Beck"],
    ["Hogsmill River", "Hogsmill", undefined, "Hogsmill River"],
    ["Little Ouse River / River Little Ouse", "Little Ouse", undefined, "River Little Ouse"],
    ["River Itchen / River Wear", "Wear", undefined, "River Wear"],
    ["River Wey / Caker Stream", "Caker Stream", undefined, "Caker Stream"],
    ["Dean / River Dean", "Dean / River Dean", "ea", "River Dean"],
    ["Bristol Avon / River Avon", "Bristol Avon / River Avon", "ea", "Bristol Avon"],
    ["River Frome (wye) / River Frome", "Frome", undefined, "River Frome"],
    ["Eden Tributary  Medway", "Eden Tributary  Medway", "ea", "River Eden"],
    ["Bourne Tributary Medway / River Bourne", "Bourne", undefined, "River Bourne"],
    ["Eridge Stream Tributary  Medway", "Eridge Stream Tributary  Medway", "ea", "Eridge Stream"],
    ["Trib (culm)", "Trib (culm)", "ea", null],
    ["Isis / River Thames", "Isis / River Thames", "ea", "River Thames"],
    ["Lawbrook / Law Brook", "Law Brook", undefined, "Law Brook"],
    ["River Burn", "Burn", "ea", "River Burn"],
    ["Western Cleddau", "Western Cleddau", "nrw", "Western Cleddau"],
    ["Great Stour", "Great Stour", "ea", "Great Stour"],
    ["Lymington", "Lymington", "ea", "River Lymington"],
    ["Ullswater", "Ullswater", "ea", "Ullswater"],
    [null, null, "nrw", null],
  ]) assert.equal(riverLabel({ ea_river: ea, river: own, source }), want, `${ea}`);
});

test("titles: a forecast is only promised where there is one", () => {
  assert.equal(gaugeTitle(g("River Severn", "Severn"), L3), "River Severn level at Bewdley: 3-day forecast");
  assert.equal(gaugeTitle(g("River Severn", "Severn", { status: "held" }), []), "River Severn level at Bewdley");
  assert.equal(gaugeTitle(g("River Severn", "Severn"), []), "River Severn level at Bewdley");
  assert.equal(gaugeTitle(g(null, null, { name: "Felinfoel" }), L3), "River level at Felinfoel: 3-day forecast");
  assert.equal(gaugeTitle(g("River Ure", "Ure", { name: "Ure level" }), []), "River Ure level at Ure");
  assert.equal(gaugeTitle(g(null, null, { name: null }), []), "River level, gauge 1");
});

test("descriptions name only the levels whose chances are given", () => {
  assert.match(gaugeDescription(g("River Severn", "Severn"), L3), /^River Severn at Bewdley, West Midlands: .*chance of Raised, High or Very high levels over the next 3 days/);
  assert.match(gaugeDescription(g("River Severn", "Severn"), [lead({ usable: { q90: true, q95: true, q99: false } })]), /chance of Raised or High levels/);
  assert.doesNotMatch(gaugeDescription(g("River Severn", "Severn"), [lead({ usable: { q90: false, q95: false, q99: false } })]), /chance/);
  assert.doesNotMatch(gaugeDescription(g("River Severn", "Severn", { status: "held" }), []), /forecast|chance|next/);
});

test("every gauge in the data reads well", () => {
  const { stations } = JSON.parse(readFileSync(new URL("../public/data/v1/stations.json", import.meta.url), "utf8"));
  for (const s of stations) {
    const t = gaugeTitle(s, s.status === "held" ? [] : L3);
    assert.doesNotMatch(t, /River (Afon|Nant|The)\b|River \S+ .*\b(River|Brook|Beck|Burn|Stream|Water|Drain) level|\/ |\(.*level|null|undefined| {2}|^level/, t);
  }
});
