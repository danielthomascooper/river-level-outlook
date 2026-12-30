"use client";
import { useEffect, useState } from "react";
import type { HourlyGauge } from "@/lib/hourly";
import { checkHours, chooseMeasure, FM, liveAfter, parseReadings, parseStations, type Feed } from "@/lib/live";

const EVERY = 5 * 60e3;
export interface Live { measure: string; pts: { t: number; m: number }[] }

interface Req { at: number; p: Promise<unknown>; ac: AbortController; users: number; done: boolean }
const reqs = new Map<string, Req>();
function getJson(url: string): { p: Promise<unknown>; release: () => void } {
  let e = reqs.get(url);
  if (!e || Date.now() - e.at > EVERY - 30e3) {
    const ac = new AbortController();
    const r: Req = { at: Date.now(), ac, users: 0, done: false, p: Promise.resolve(null) };
    r.p = fetch(url, { signal: ac.signal }).then((x) => (x.ok ? x.json() : null));
    r.p.then(() => { r.done = true; }, () => { if (reqs.get(url) === r) reqs.delete(url); });
    reqs.set(url, r);
    e = r;
  }
  const r = e;
  r.users++;
  let gone = false;
  return { p: r.p, release: () => {
    if (gone) return;
    gone = true;
    if (--r.users <= 0 && !r.done) { r.ac.abort(); if (reqs.get(url) === r) reqs.delete(url); }
  } };
}

export function useLive(feed: Feed | null | undefined, h: HourlyGauge | null): Live | null {
  const [got, setGot] = useState<{ key: string; live: Live | null } | null>(null);
  const checks = h && !h.held ? checkHours(h.obs) : [];
  const key = feed && checks.length ? `${feed.ref ?? feed.rloi}:${h!.issue}` : "";
  const ref = feed?.ref ?? null, rloi = feed?.rloi ?? null, offset = feed?.offset ?? 0;
  const first = checks[0]?.t ?? 0, last = checks[checks.length - 1]?.t ?? 0;
  useEffect(() => {
    if (!key) return;
    let dead = false, at = 0, busy = false;
    const held: (() => void)[] = [];
    const get = (url: string) => { const g = getJson(url); held.push(g.release); return g.p; };
    const read = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true; at = Date.now();
      try {
        const refs = ref ? [ref] : parseStations(await get(`${FM}/id/stations?RLOIid=${encodeURIComponent(rloi!)}`));
        const since = new Date(first - 60e3).toISOString().slice(0, 19) + "Z";
        const all = await Promise.all(refs.slice(0, 3).map((r) =>
          get(`${FM}/id/stations/${encodeURIComponent(r)}/readings?_sorted&_limit=2000&since=${since}`).then(parseReadings)));
        const rs = all.flat();
        const c = chooseMeasure(rs, checks, offset);
        const live = c ? { measure: c.measure, pts: liveAfter(rs, c.measure, offset, last) } : null;
        if (!dead) setGot({ key, live: live && live.pts.length ? live : null });
      } catch { }
      busy = false;
    };
    read();
    const timer = setInterval(read, EVERY);
    const onVis = () => { if (document.visibilityState === "visible" && Date.now() - at >= EVERY) read(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { dead = true; clearInterval(timer); document.removeEventListener("visibilitychange", onVis); held.forEach((f) => f()); };
    // checks follow from h, which the key names by its issue
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, offset, first, last]);
  return got && got.key === key ? got.live : null;
}
