// Groups gauges by river and orders them from source to mouth, following each gauge's pointer to the next one
// downstream.
const LOOSE_KM = 25, BIG_TOWNS = 250, TOWN_KM = 5;

const SAME_RIVER = {
  "Isis / River Thames": "Thames", "Bedford Ouse": "Great Ouse", "Bristol Avon / River Avon": "Avon",
  "Vyrnwy (Efyrnwy)": "Vyrnwy", "Sea Cut / Seacut": "Sea Cut", "Don / Rier Don": "Don",
  "Frome (severn) / River Frome": "Frome", "Frome (wye) / River Frome": "Frome", "Frome (severn)": "Frome", "Frome (wye)": "Frome",
  "Colne / River Coln": "Coln", "Lee / River Lea Or Lee": "Lee", "Lee / Lee Flood Relief Channel": "Lee",
  "Upper Lee": "Lee", "Dorset Frome / River Frome": "Frome", "Barnstaple Yeo / River Yeo": "Yeo",
  "Frome (Bristol)": "Bristol Frome", "Cherwell / River Ray": "Ray",
};
const KNOWN_AS = { "Bristol Avon / River Avon": "Bristol Avon", "Dorset Frome / River Frome": "Dorset Frome", "Barnstaple Yeo / River Yeo": "Barnstaple Yeo" };
const plain = (t) => t.toLowerCase().replace(/\b(river|the)\b/g, "").replace(/[^a-z0-9]+/g, "");
const riverName = (r) => {
  if (!r) return r;
  if (SAME_RIVER[r]) return SAME_RIVER[r];
  const [a, b, more] = r.split(" / ");
  return b && !more && plain(a) === plain(b) ? a : r;
};
const ONE_RIVER = new Set(["Great Ouse"]);
// Two different rivers of this name meet the same main river close together.
const NEVER_JOIN = new Set(["Bran"]);

const RAD = Math.PI / 180;
export function km(a, b) {
  const x = (b.lon - a.lon) * RAD * Math.cos(((a.lat + b.lat) / 2) * RAD), y = (b.lat - a.lat) * RAD;
  return 6371 * Math.hypot(x, y);
}

export function riversIndex(allStations, net, places = []) {
  const stations = allStations.map((s) => ({ ...s, raw: s.river, river: riverName(s.river) }));
  const S = new Map(stations.map((s) => [s.id, s]));
  const ptr = (id) => { const e = net[id]; return e && e[0] !== null && S.has(e[0]) ? { d: e[0], km: e[1] ?? 0 } : null; };

  const same = new Map(), exit = new Map();
  for (const s of stations) {
    if (!s.river || !net[s.id]) continue;
    let dist = 0, hops = 0;
    for (let e = ptr(s.id); e && hops++ < 1000; e = ptr(e.d)) {
      dist += e.km;
      if (S.get(e.d).river === s.river) { same.set(s.id, { d: e.d, km: dist }); break; }
    }
    if (!same.has(s.id)) exit.set(s.id, ptr(s.id));
  }
  const meet = new Map();
  for (const [id, e] of exit) {
    if (!e || NEVER_JOIN.has(S.get(id).river)) continue;
    const k = `${S.get(id).river}|${e.d}`;
    (meet.get(k) ?? meet.set(k, []).get(k)).push(id);
  }
  const virtual = new Set();
  for (const [k, roots] of meet) {
    if (roots.length < 2) continue;
    virtual.add(k);
    for (const r of roots) { same.set(r, { d: k, km: exit.get(r).km }); exit.delete(r); }
  }
  const kids = new Map();
  for (const [u, e] of same) (kids.get(e.d) ?? kids.set(e.d, []).get(e.d)).push(u);

  const reach = new Map();
  const reachOf = (id) => {
    if (!reach.has(id)) reach.set(id, Math.max(0, ...(kids.get(id) ?? []).map((k) => same.get(k).km + reachOf(k))));
    return reach.get(id);
  };
  const orderFrom = (id) => {
    const ks = [...(kids.get(id) ?? [])];
    const self = virtual.has(id) ? [] : [id];
    if (!ks.length) return self;
    const span = (k) => same.get(k).km + reachOf(k);
    const trunk = ks.reduce((a, b) => (span(b) > span(a) ? b : a));
    const sides = ks.filter((k) => k !== trunk).sort((a, b) => same.get(b).km - same.get(a).km || a - b);
    return [...orderFrom(trunk), ...sides.flatMap(orderFrom), ...self];
  };

  const byName = new Map();
  for (const s of stations) if (s.river) (byName.get(s.river) ?? byName.set(s.river, []).get(s.river)).push(s);

  const notes = { groups: 0, ordered: 0, unordered: 0, ordered_gauges: 0, unordered_gauges: 0, met: [], joined: [] };
  const out = [];
  const alpha = (a, b) => (S.get(a).name ?? "").localeCompare(S.get(b).name ?? "", "en") || a - b;
  for (const [name, ss] of byName) {
    let parts = [];
    for (const s of ss) {
      if (!net[s.id]) parts.push({ ids: [s.id], o: 0, loose: true, n: 1 });
      else if (!same.has(s.id)) { const ids = orderFrom(s.id); parts.push({ ids, o: ids.length, loose: exit.get(s.id) === null, n: 1 }); }
    }
    for (const k of virtual) if (k.startsWith(`${name}|`)) {
      const ids = orderFrom(k);
      parts.push({ ids, o: ids.length, loose: false, n: 1 });
      notes.met.push(`${name}: ${ids.map((id) => S.get(id).name).join(", ")}`);
    }
    const gap = (a, b) => { let m = Infinity; for (const x of a.ids) for (const y of b.ids) m = Math.min(m, km(S.get(x), S.get(y))); return m; };
    for (;;) {
      let best = null;
      if (!NEVER_JOIN.has(name)) for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
        if (!ONE_RIVER.has(name) && !parts[i].loose && !parts[j].loose) continue;
        const d = gap(parts[i], parts[j]);
        if (d > LOOSE_KM && !ONE_RIVER.has(name)) continue;
        if (!best || d < best.d) best = { i, j, d };
      }
      if (!best) break;
      const a = parts[best.i], b = parts[best.j];
      const [main, other] = a.o > b.o || (a.o === b.o && a.ids.length >= b.ids.length) ? [a, b] : [b, a];
      const rest = [...main.ids.slice(main.o), ...other.ids].sort(alpha);
      parts = parts.filter((_, k) => k !== best.i && k !== best.j);
      parts.push({ ids: [...main.ids.slice(0, main.o), ...rest], o: main.o, loose: a.loose && b.loose, n: a.n + b.n });
    }
    for (const p of parts) {
      const pts = p.ids.map((id) => S.get(id));
      const est = p.n > 1 ? 1 : 0;
      if (est) notes.joined.push(`${name}: ${p.ids.slice(0, p.o).map((id) => S.get(id).name).join(", ")} + ${p.ids.slice(p.o).map((id) => S.get(id).name).join(", ")}`);
      out.push({
        name, g: p.ids, est, o: est ? (p.o >= 2 ? p.o : 0) : p.ids.length,
        known: pts.map((q) => KNOWN_AS[q.raw]).find(Boolean),
        bbox: [Math.min(...pts.map((q) => q.lon)), Math.min(...pts.map((q) => q.lat)), Math.max(...pts.map((q) => q.lon)), Math.max(...pts.map((q) => q.lat))],
      });
    }
  }

  const count = new Map();
  for (const r of out) count.set(r.name, (count.get(r.name) ?? 0) + 1);
  const slug = (t) => t.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const town = new Map();
  places.forEach((p, rank) => { const k = p[0].toLowerCase(); (town.get(k) ?? town.set(k, []).get(k)).push([rank, p[1], p[2]]); });
  const big = places.slice(0, BIG_TOWNS).map((p, rank) => ({ name: p[0], rank, lat: p[1], lon: p[2] }));
  const namedFor = (g) => {
    const words = (g.name ?? "").replace(/[(),]/g, " ").split(/\s+/).filter(Boolean);
    for (let n = words.length; n > 0; n--) {
      const name = words.slice(0, n).join(" ");
      const hit = (town.get(name.toLowerCase()) ?? []).find((t) => km(g, { lat: t[1], lon: t[2] }) <= 10);
      if (hit) return { name, rank: hit[0] };
    }
    return null;
  };
  const townOf = (g) => {
    const near = big.find((t) => km(g, t) <= TOWN_KM);
    const named = namedFor(g);
    return near && (!named || near.rank * 4 < named.rank) ? near : named;
  };
  const nice = (t) => t.replace(/\(([a-z])/g, (_, c) => `(${c.toUpperCase()}`);
  const seen = new Set();
  for (const r of out) {
    if (r.known) r.label = r.known;
    else if (count.get(r.name) > 1) {
      const towns = r.g.map((id, i) => ({ i, t: townOf(S.get(id)) })).filter((x) => x.t);
      const uniq = towns.filter((x, k) => towns.findIndex((y) => y.t.name === x.t.name) === k);
      let names = uniq.sort((a, b) => a.t.rank - b.t.rank).slice(0, 2).sort((a, b) => a.i - b.i).map((x) => x.t.name);
      const bare = (t) => t && t.replace(/\s*\(.*$/, "").replace(/,.*$/, "").trim();
      if (!names.length) names = [...new Set([r.g[0], r.g[r.g.length - 1]].map((id) => bare(S.get(id).name)).filter(Boolean))];
      r.label = names.length ? `${nice(r.name)} (${names.join(", ")})` : nice(r.name);
    } else r.label = nice(r.name);
    let id = slug(r.label), k = 2;
    while (seen.has(id)) id = `${slug(r.label)}-${k++}`;
    seen.add(id); r.id = id;
    delete r.known;
  }
  out.sort((a, b) => a.label.localeCompare(b.label, "en"));
  notes.groups = out.length;
  for (const r of out) { if (r.est) { notes.unordered++; notes.unordered_gauges += r.g.length; } else { notes.ordered++; notes.ordered_gauges += r.g.length; } }
  return { rivers: out, notes };
}
