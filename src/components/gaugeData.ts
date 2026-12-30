"use client";
import { useEffect, useState } from "react";
import type { Latest, StationDetail } from "@/lib/types";

export type Fetched<T> = { state: "loading" } | { state: "missing" } | { state: "error" } | { state: "ok"; data: T };

const cache = new Map<string, Promise<Fetched<unknown>>>();

function get<T>(url: string): Promise<Fetched<T>> {
  let p = cache.get(url) as Promise<Fetched<T>> | undefined;
  if (!p) {
    p = fetch(url).then(async (r): Promise<Fetched<T>> =>
      r.status === 404 ? { state: "missing" } : r.ok ? { state: "ok", data: (await r.json()) as T } : { state: "error" })
      .catch((): Fetched<T> => ({ state: "error" }));
    cache.set(url, p);
    p.then((x) => { if (x.state === "error") cache.delete(url); });
  }
  return p;
}

function useFetched<T>(url: string): Fetched<T> {
  const [res, setRes] = useState<{ url: string; r: Fetched<T> } | null>(null);
  useEffect(() => {
    let live = true;
    get<T>(url).then((r) => { if (live) setRes({ url, r }); });
    return () => { live = false; };
  }, [url]);
  return res && res.url === url ? res.r : { state: "loading" };
}

export const useGauge = (id: number) => useFetched<StationDetail>(`/data/v1/stations/${id}.json`);
export const useLatest = () => useFetched<Latest>("/data/v1/latest.json");

