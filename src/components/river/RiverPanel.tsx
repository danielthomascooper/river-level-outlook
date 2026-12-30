"use client";
import "./river.css";
import { useEffect, useState } from "react";
import type { RiverRowsData } from "@/lib/riverrows";
import RiverRows from "./RiverRows";

const files = new Map<string, Promise<RiverRowsData | null>>();
function load(key: string) {
  let p = files.get(key);
  if (!p) {
    p = fetch(`/river-data/${key}.json`).then((r) => (r.ok ? (r.json() as Promise<RiverRowsData>) : null)).catch(() => null);
    files.set(key, p);
    p.then((d) => { if (!d) files.delete(key); });
  }
  return p;
}

export default function RiverPanel({ river, hi, onHover, onPick, children }: {
  river: string; hi: number | null; onHover: (id: number | null) => void; onPick: (id: number) => void; children: React.ReactNode;
}) {
  const [got, setGot] = useState<{ river: string; d: RiverRowsData | null } | null>(null);
  useEffect(() => { let on = true; load(river).then((d) => { if (on) setGot({ river, d }); }); return () => { on = false; }; }, [river]);
  if (got?.river !== river) return <div className="rv-wait" aria-busy="true" />;
  return got.d ? <RiverRows key={river} {...got.d} compact hi={hi} onHover={onHover} onPick={onPick} /> : <>{children}</>;
}
