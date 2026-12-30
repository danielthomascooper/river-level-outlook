// Apart from the worker so the page can do the same work itself where a worker does not start.
import { lineSet, loadLineSet, tiler, type Bands, type Quiet } from "@/lib/riverlines";
import type { RiverMapData } from "@/lib/riverrows";

export type Ask = { level: { origin: string; issue: string; bands: Bands; quiet: Quiet } } | { tile: [number, number, number] };
export type Answer = boolean | ArrayBuffer;

export function answerer(only?: RiverMapData): (q: Ask) => Promise<Answer> {
  let set: ReturnType<typeof loadLineSet> | null = only ? Promise.resolve(lineSet(only.rivers, only.one, only.state)) : null;
  let cut: ReturnType<typeof tiler> | null = null, latest = 0;
  return async (q) => {
    if ("tile" in q) return cut ? cut(...q.tile) : new ArrayBuffer(0);
    const n = ++latest, level = await (set ??= loadLineSet(q.level.origin, q.level.issue));
    if (!level) { set = null; return false; }
    if (n === latest) cut = tiler(level(q.level.bands, q.level.quiet));
    return true;
  };
}
