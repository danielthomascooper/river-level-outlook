// Saved gauges and levels, kept only in this browser. Storage can be unavailable, so every access is wrapped.

export interface Height { m: number; note: string }
export interface Window { lo: number | null; hi: number | null; note: string }
export type Level = Height | Window;
export const isWindow = (l: Level): l is Window => !("m" in l);
export interface Mine { gauges: number[]; levels: Record<string, Level[]> }

export const KEY = "rlo.mine.v1";
export const MAX_GAUGES = 60, MAX_LEVELS = 6, MIN_M = -10, MAX_M = 60, MAX_NOTE = 60;

const EMPTY: Mine = { gauges: [], levels: {} };
export const emptyMine = (): Mine => EMPTY;

const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g;
export const cleanNote = (s: unknown) =>
  (typeof s === "string" ? s.replace(CONTROL, " ").replace(/\s+/g, " ").trim() : "").slice(0, MAX_NOTE);

const okId = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0;

const okM = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= MIN_M && v <= MAX_M ? Math.round(v * 1000) / 1000 : null;

function cleanLevel(x: unknown): Level | null {
  if (!x || typeof x !== "object") return null;
  const o = x as { m?: unknown; lo?: unknown; hi?: unknown; note?: unknown }, note = cleanNote(o.note);
  if (o.m !== undefined) { const m = okM(o.m); return m === null ? null : { m, note }; }
  const lo = okM(o.lo), hi = okM(o.hi);
  if ((lo === null && (o.lo ?? null) !== null) || (hi === null && (o.hi ?? null) !== null) || (lo === null && hi === null)) return null;
  if (lo !== null && lo === hi) return { m: lo, note };
  return lo !== null && hi !== null && lo > hi ? { lo: hi, hi: lo, note } : { lo, hi, note };
}

function cleanLevels(list: unknown): Level[] {
  if (!Array.isArray(list)) return [];
  const out: Level[] = [];
  for (const x of list) {
    const l = cleanLevel(x);
    if (l) out.push(l);
    if (out.length === MAX_LEVELS) break;
  }
  return out;
}

const same = (a: Level, b: Level) => a.note === b.note
  && (isWindow(a) ? isWindow(b) && a.lo === b.lo && a.hi === b.hi : !isWindow(b) && a.m === b.m);

export function sanitize(v: unknown): Mine {
  const o = (v ?? {}) as { gauges?: unknown; levels?: unknown };
  const gauges: number[] = [];
  if (Array.isArray(o.gauges)) for (const g of o.gauges) if (okId(g) && !gauges.includes(g) && gauges.length < MAX_GAUGES) gauges.push(g);
  const levels: Record<string, Level[]> = {};
  if (o.levels && typeof o.levels === "object" && !Array.isArray(o.levels)) {
    for (const [k, list] of Object.entries(o.levels as Record<string, unknown>)) {
      if (!/^\d{1,15}$/.test(k) || !okId(Number(k))) continue;
      const c = cleanLevels(list);
      if (c.length && (gauges.includes(Number(k)))) levels[String(Number(k))] = c;
    }
  }
  return { gauges, levels };
}

let memRaw = "";
const listeners = new Set<() => void>();
let lastRaw: string | null = null;
let lastVal: Mine = EMPTY;

function readRaw(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return memRaw;
  }
}

function parse(raw: string): Mine {
  if (!raw) return EMPTY;
  try {
    return sanitize(JSON.parse(raw));
  } catch {
    return EMPTY;
  }
}

export function load(): Mine {
  const raw = readRaw();
  if (raw !== lastRaw) { lastRaw = raw; lastVal = parse(raw); }
  return lastVal;
}

export function save(m: Mine): void {
  const clean = sanitize(m);
  const raw = clean.gauges.length ? JSON.stringify(clean) : "";
  memRaw = raw;
  try {
    if (raw) localStorage.setItem(KEY, raw); else localStorage.removeItem(KEY);
  } catch { }
  for (const l of listeners) l();
}

export function has(id: number): boolean {
  return load().gauges.includes(id);
}

export function toggleGauge(id: number): void {
  const m = load();
  if (m.gauges.includes(id)) {
    const levels = { ...m.levels };
    delete levels[String(id)];
    save({ gauges: m.gauges.filter((g) => g !== id), levels });
  } else if (m.gauges.length < MAX_GAUGES) {
    save({ gauges: [...m.gauges, id], levels: m.levels });
  }
}

export function removeGauge(id: number): void {
  if (has(id)) toggleGauge(id);
}

export function setLevels(id: number, list: Level[]): void {
  const m = load();
  const levels = { ...m.levels };
  const c = cleanLevels(list);
  if (c.length) levels[String(id)] = c; else delete levels[String(id)];
  save({ gauges: m.gauges.includes(id) || m.gauges.length >= MAX_GAUGES ? m.gauges : [...m.gauges, id], levels });
}

export function merge(extra: Mine): void {
  const m = load();
  const gauges = [...m.gauges];
  for (const g of extra.gauges) if (!gauges.includes(g) && gauges.length < MAX_GAUGES) gauges.push(g);
  const levels = { ...m.levels };
  for (const [k, list] of Object.entries(extra.levels)) {
    if (!gauges.includes(Number(k))) continue;
    const have = [...(levels[k] ?? [])];
    for (const l of list) if (have.length < MAX_LEVELS && !have.some((h) => same(h, l))) have.push(l);
    levels[k] = have;
  }
  save({ gauges, levels });
}

export function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY || e.key === null) cb(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(cb); window.removeEventListener("storage", onStorage); };
}

// A height is [m, note] and a window [low, note, high]. The version stays 1, so links made before windows existed
// still open.

const b64 = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const unb64 = (s: string) => {
  const t = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(t + "=".repeat((4 - (t.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

export function encodeShare(m: Mine = load()): string {
  const c = sanitize(m);
  const l: Record<string, ([number, string] | [number | null, string, number | null])[]> = {};
  for (const [k, list] of Object.entries(c.levels)) l[k] = list.map((x) => (isWindow(x) ? [x.lo, x.note, x.hi] : [x.m, x.note]));
  return b64(JSON.stringify({ v: 1, g: c.gauges, l }));
}

export function decodeShare(hash: string): Mine | null {
  try {
    const h = hash.replace(/^#/, "");
    if (!h || h.length > 20000) return null;
    const o = JSON.parse(unb64(h)) as { v?: number; g?: unknown; l?: Record<string, unknown> };
    if (o.v !== 1 || !Array.isArray(o.g)) return null;
    const levels: Record<string, Level[]> = {};
    if (o.l && typeof o.l === "object") {
      for (const [k, list] of Object.entries(o.l)) {
        if (Array.isArray(list)) levels[k] = list.map((x) => (!Array.isArray(x) ? { m: NaN, note: "" }
          : x.length > 2 ? { lo: x[0] as number | null, hi: x[2] as number | null, note: x[1] as string } : { m: x[0] as number, note: x[1] as string }));
      }
    }
    const m = sanitize({ gauges: o.g, levels });
    return m.gauges.length ? m : null;
  } catch {
    return null;
  }
}
