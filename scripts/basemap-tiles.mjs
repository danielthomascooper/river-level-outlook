// Writes public/basemap: OpenFreeMap's tiles for zooms 3 to 7, cut down to what the map draws. The originals carry
// every place name in some seventy languages.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import { fromVectorTileJs } from "@maplibre/vt-pbf";
import { featureFilter } from "@maplibre/maplibre-gl-style-spec";

const HOST = "https://tiles.openfreemap.org", BOX = [-26, 46.8, 22, 59], NEAR = [-6.5, 49.8, 2.2, 56];
const AT = { 3: BOX, 4: BOX, 5: BOX, 6: NEAR, 7: NEAR }, ZOOMS = Object.keys(AT).map(Number);
const OUT = path.join(import.meta.dirname, "..", "public", "basemap");
const TOLERANCE = 2;                                   // tile units (4096 to a tile)
const PARK = 64;                                       // square tile units
const get = async (u) => { const r = await fetch(u, { headers: { "User-Agent": "river-level-research/0.1" } }); if (!r.ok) throw new Error(`${r.status} ${u}`); return r; };

const keep = new Map(), draws = new Map();
for (const name of ["positron", "dark"]) {
  for (const l of (await (await get(`${HOST}/styles/${name}`)).json()).layers) {
    if (!l["source-layer"] || (l.minzoom ?? 0) > Math.max(...ZOOMS) + 1 || l.layout?.visibility === "none") continue;
    const props = keep.get(l["source-layer"]) ?? keep.set(l["source-layer"], new Set()).get(l["source-layer"]);
    JSON.stringify([l.filter, l.layout, l.paint], (_, v) => { if (Array.isArray(v) && (v[0] === "get" || v[0] === "has") && typeof v[1] === "string") props.add(v[1]); return v; });
    const by = draws.get(l["source-layer"]) ?? draws.set(l["source-layer"], []).get(l["source-layer"]);
    by.push({ type: { symbol: 0, line: 2, fill: 3 }[l.type], min: Math.floor(l.minzoom ?? 0), max: l.maxzoom ?? 99, filter: featureFilter(l.filter) });
  }
}
const drawn = (layer, z, f) => draws.get(layer).some((d) => d.min <= z && d.max > z && (d.type === 0 || f.type >= d.type) && d.filter.filter({ zoom: z }, { type: f.type, properties: f.properties }));

const px = (lon, z) => ((lon + 180) / 360) * 2 ** z, py = (lat, z) => (0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI)) * 2 ** z;

function thin(p) {
  if (p.length < 3) return p;
  const on = new Uint8Array(p.length), todo = [[0, p.length - 1]];
  on[0] = on[p.length - 1] = 1;
  while (todo.length) {
    const [a, b] = todo.pop(), dx = p[b].x - p[a].x, dy = p[b].y - p[a].y, len = dx * dx + dy * dy;
    let far = 0, at = -1;
    for (let i = a + 1; i < b; i++) {
      const t = len ? Math.min(1, Math.max(0, ((p[i].x - p[a].x) * dx + (p[i].y - p[a].y) * dy) / len)) : 0;
      const d = Math.hypot(p[a].x + t * dx - p[i].x, p[a].y + t * dy - p[i].y);
      if (d > far) { far = d; at = i; }
    }
    if (far > TOLERANCE) { on[at] = 1; todo.push([a, at], [at, b]); }
  }
  return p.filter((_, i) => on[i]);
}

const area = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p.x * q.y - q.x * p.y; }, 0)) / 2;
const outer = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p.x * q.y - q.x * p.y; }, 0) > 0;
function seen(rings) {
  let on = false;
  return rings.filter((r) => { const big = area(r) >= PARK; if (outer(r)) return (on = big); return on && big; });
}

function within(p, inside) {
  const out = [];
  let run = null;
  for (let i = 1; i < p.length; i++) {
    if (!inside([p[i - 1], p[i]])) { run = null; continue; }
    if (!run) out.push((run = [p[i - 1]]));
    run.push(p[i]);
  }
  return out;
}

function slim(bytes, z, x0, y0) {
  const layers = {}, [w, n] = [px(BOX[0] - 1, z) - x0, py(BOX[3] + 1, z) - y0], [e, s] = [px(BOX[2] + 1, z) - x0, py(BOX[1] - 1, z) - y0];
  for (const [name, l] of Object.entries(new VectorTile(new PbfReader(bytes)).layers)) {
    const props = keep.get(name);
    if (!props) continue;
    const inside = (ps) => { const xs = ps.map((p) => p.x / l.extent), ys = ps.map((p) => p.y / l.extent); return Math.max(...xs) >= w && Math.min(...xs) <= e && Math.max(...ys) >= n && Math.min(...ys) <= s; };
    const features = [];
    for (let i = 0; i < l.length; i++) {
      const f = l.feature(i);
      if (!drawn(name, z, f)) continue;
      const whole = f.loadGeometry(), all = name === "park" ? seen(whole) : whole;
      const g = f.type === 2 ? all.flatMap((r) => within(r, inside)).map(thin) : all.filter(inside);
      if (g.length) features.push({ id: f.id, type: f.type, extent: f.extent, loadGeometry: () => g,
                                    properties: Object.fromEntries(Object.entries(f.properties).filter(([k]) => props.has(k))) });
    }
    if (features.length) layers[name] = { version: l.version, name, extent: l.extent, length: features.length, feature: (i) => features[i] };
  }
  return fromVectorTileJs({ layers });
}

const { tiles: [url] } = await (await get(`${HOST}/planet`)).json();
const X = (lon, z) => Math.floor(px(lon, z)), Y = (lat, z) => Math.floor(py(lat, z));
fs.rmSync(OUT, { recursive: true, force: true });
let n = 0, was = 0, now = 0;
for (const z of ZOOMS) for (let x = X(AT[z][0], z); x <= X(AT[z][2], z); x++) for (let y = Y(AT[z][3], z); y <= Y(AT[z][1], z); y++) {
  const bytes = new Uint8Array(await (await get(url.replace("{z}", z).replace("{x}", x).replace("{y}", y))).arrayBuffer());
  const out = slim(bytes, z, x, y), file = path.join(OUT, `${z}/${x}/${y}.pbf`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, out);
  const gz = (b) => zlib.gzipSync(b).length;
  n++; was += gz(bytes); now += gz(out);
  console.log(`${z}/${x}/${y}  ${(gz(bytes) / 1024).toFixed(0)} -> ${(gz(out) / 1024).toFixed(0)} KB gzipped`);
}
console.log(`${n} tiles of ${url}, ${(was / 1024).toFixed(0)} -> ${(now / 1024).toFixed(0)} KB gzipped`);
