"use client";
// A worker cuts the river lines into vector tiles. As GeoJSON they block the page while they are copied to the
// library's worker.
import type { Band, GaugeState } from "@/lib/gaugestate";
import type { RiverMapData } from "@/lib/riverrows";
import type { Answer, Ask } from "./riverTiles";

export interface RiverLines {
  serve: (ml: Pick<typeof import("maplibre-gl"), "addProtocol">) => void;
  at: (states: Map<number, GaugeState>, issue: string) => Promise<string | null>;
  remove: () => void;
}
const SCHEME = "rlo-rivers", made = new Map<number, (tile: [number, number, number]) => Promise<ArrayBuffer>>();
let count = 0;

function viaWorker(): { ask: (q: Ask) => Promise<Answer | undefined>; end: () => void } {
  let w: Worker | null = null, n = 0;
  const waiting = new Map<number, (r: Answer | undefined) => void>();
  const fail = () => { w?.terminate(); w = null; for (const f of waiting.values()) f(undefined); waiting.clear(); };
  try {
    w = new Worker(new URL("./riverLines.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e: MessageEvent<{ n: number; r: Answer }>) => { waiting.get(e.data.n)?.(e.data.r); waiting.delete(e.data.n); };
    w.onerror = fail;
  } catch { w = null; }
  return { ask: (q) => new Promise((ok) => { if (!w) { ok(undefined); return; } waiting.set(++n, ok); w.postMessage({ n, q }); }), end: fail };
}

export function riverLines(only?: RiverMapData): RiverLines {
  const id = ++count;
  let version = 0, dead = false, worker: ReturnType<typeof viaWorker> | null = null, inPage = !!only;
  let here: Promise<(q: Ask) => Promise<Answer>> | null = null;
  const ask = async (q: Ask): Promise<Answer> => {
    if (!inPage) {
      const r = await (worker ??= viaWorker()).ask(q);
      if (r !== undefined || dead) return r ?? false;
      inPage = true;
    }
    return (await (here ??= import("./riverTiles").then((m) => m.answerer(only))))(q);
  };
  made.set(id, async (tile) => { const r = await ask({ tile }); return r instanceof ArrayBuffer ? r : new ArrayBuffer(0); });
  return {
    serve: (ml) => ml.addProtocol(SCHEME, async ({ url }) => {
      const [, map, z, x, y] = /\/\/(\d+)\/\d+\/(\d+)\/(\d+)\/(\d+)$/.exec(url)!.map(Number);
      return { data: (await made.get(map)?.([z, x, y])) ?? new ArrayBuffer(0) };
    }),
    at: async (states, issue) => {
      const bands = new Map([...states].flatMap(([g, s]): [number, Band][] => (s.now === null || (s.ctl && s.now === 0) ? [] : [[g, s.now]])));
      const quiet = new Set([...states].flatMap(([g, s]) => (s.ctl && s.now === 0 ? [g] : [])));
      const ok = await ask({ level: { origin: location.origin, issue, bands, quiet } }).catch(() => false);
      return ok && !dead ? `${SCHEME}://${id}/${++version}/{z}/{x}/{y}` : null;
    },
    remove: () => { dead = true; made.delete(id); worker?.end(); },
  };
}
