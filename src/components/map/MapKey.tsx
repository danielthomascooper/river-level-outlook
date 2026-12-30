"use client";
import { useSyncExternalStore } from "react";
import { ArrowIcon, MarkIcon } from "@/components/gauge/Mark";
import { OfficialBadge } from "@/components/official";
import { BAND_NAMES, type Band, type KeyItem } from "@/lib/gaugestate";
import type { LevelsTime } from "@/lib/levelstime";

const BANDS: [KeyItem, Band][] = [["n", 0], ["r", 1], ["h", 2], ["v", 3]];

const AreaSwatch = () => (
  <svg className="kzone" aria-hidden="true" width="30" height="14" viewBox="0 0 30 14">
    <rect className="zf" x="1" y="1" width="12" height="12" /><rect x="1" y="1" width="12" height="12" strokeWidth="1" strokeOpacity=".5" />
    <rect className="zf" x="17" y="1" width="12" height="12" /><path d="M17 7l6-6M17 13L29 1M23 13l6-6" strokeWidth="1" /><rect x="17" y="1" width="12" height="12" strokeWidth="1.6" />
  </svg>
);

const foldSubs = new Set<() => void>();
const subFold = (f: () => void) => { foldSubs.add(f); return () => { foldSubs.delete(f); }; };
const readFold = () => { try { return localStorage.getItem("rlo-key") === "folded"; } catch { return false; } };

export default function MapKey({ keys, when, official = false, areas = false, onToggle, onClear }: { keys: KeyItem[]; when: LevelsTime; official?: boolean; areas?: boolean; onToggle: (k: KeyItem) => void; onClear: () => void }) {
  const item = (k: KeyItem, body: React.ReactNode) => (
    <li key={k}>
      <button type="button" aria-pressed={keys.includes(k)} onClick={() => onToggle(k)}>{body}</button>
    </li>
  );
  const folded = useSyncExternalStore(subFold, readFold, () => false);
  const fold = (v: boolean) => { try { localStorage.setItem("rlo-key", v ? "folded" : "open"); } catch {} foldSubs.forEach((f) => f()); };
  return (
    <div className="mkey" role="group" aria-label="Key: show only" data-on={keys.length ? "" : undefined} data-folded={folded ? "" : undefined}>
      <button type="button" className="kopen" aria-expanded="false" onClick={() => fold(false)}>
        <MarkIcon mark={{ b: 1, up: 0, fall: null }} size={14} /><MarkIcon mark={{ b: 2, up: 0, fall: null }} size={14} /><MarkIcon mark={{ b: 3, up: 0, fall: null }} size={14} />Key
      </button>
      <button type="button" className="kshut" aria-label="Hide the key" aria-expanded="true" onClick={() => fold(true)}>
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7l5 5 5-5" /></svg>
      </button>
      <div className="kgrp">
        <p className={when.late ? "khead late" : "khead"} id="key-now"><b>{when.head}</b>{when.time && ` · ${when.time}`}</p>
        <ul aria-labelledby="key-now">
          {BANDS.map(([k, b]) => item(k, <><MarkIcon mark={{ b, up: 0, fall: null }} size={16} />{b > 0 && <i className={`kline kl${b}`} aria-hidden="true" />}{BAND_NAMES[b]}</>))}
        </ul>
      </div>
      <div className="kgrp kar">
        <p className="khead" id="key-next"><b>{when.ahead}</b></p>
        <ul aria-labelledby="key-next">
          {item("up", <><ArrowIcon size={16} />rising</>)}
          {item("dn", <><ArrowIcon size={16} down />falling</>)}
        </ul>
      </div>
      {keys.length > 0 && (
        <button type="button" className="kclr" aria-label="Show all" onClick={onClear}>
          <svg aria-hidden="true" width="12" height="12" viewBox="0 0 18 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M4 4l10 10M14 4L4 14" /></svg>
        </button>
      )}
      {(official || areas) && <p className="koff">{official && <OfficialBadge sev={3} size={16} />}{areas && <AreaSwatch />}Environment Agency alert or warning</p>}
    </div>
  );
}
