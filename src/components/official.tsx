"use client";
import { useEffect, useSyncExternalStore } from "react";
import { useNow } from "@/components/RelDay";
import { BADGE_H, badgePaths, badgeWidth, byGauge, FLOODS_URL, fresh, officialName, officialPage, parseFloods, REUSE_MS, sinceText,
  type AreaLinks, type Feed, type Message, type Severity } from "@/lib/official";
import { localTime } from "@/lib/when";

const KEY = "rlo-official", WAIT_MS = 10e3;
export interface Official { at: number; by: Map<number, Message[]>; msgs: Message[] }

let state: Official | null = null, asked: string | null = null, last = 0, busy = false;
const subs = new Set<() => void>();
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

const kept = (): Feed | null => {
  try {
    const f = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Feed | null;
    return f && Array.isArray(f.msgs) && Math.abs(Date.now() - f.at) < REUSE_MS ? f : null;
  } catch { return null; }
};
const getJson = async (url: string, init?: RequestInit): Promise<unknown> => {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(WAIT_MS) });
  if (!r.ok) throw new Error(url);
  return r.json();
};

const put = (s: Official | null) => { state = s; subs.forEach((f) => f()); };
async function load() {
  if (busy) return;
  busy = true; last = Date.now();
  let next: Official | null = null;
  try {
    let feed = kept();
    if (!feed) {
      const at = Date.now();
      // not from the browser's cache: the time shown is when the Agency was asked
      const msgs = parseFloods(await getJson(FLOODS_URL, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" }));
      if (!msgs) throw new Error("floods");
      feed = { at, msgs };
      try { sessionStorage.setItem(KEY, JSON.stringify(feed)); } catch { }
    }
    next = { at: feed.at, msgs: feed.msgs, by: feed.msgs.length ? byGauge(feed.msgs, (await getJson("/official/areas.json")) as AreaLinks) : new Map() };
  } catch { }
  busy = false;
  put(next);
}
function onView() {
  if (document.visibilityState !== "visible") return;
  if (state && !fresh(state.at, Date.now())) put(null);
  if (Date.now() - (state?.at ?? last) >= REUSE_MS) void load();
}
function ask() {
  if (asked === location.pathname) return;
  if (asked === null) document.addEventListener("visibilitychange", onView);
  asked = location.pathname;
  void load();
}

export function useOfficial(): Official | null {
  const s = useSyncExternalStore(subscribe, () => state, () => null), now = useNow();
  useEffect(ask, []);
  // The clock ticks by the minute, so a list just read can be a little ahead of it.
  return s && fresh(s.at, now) ? s : null;
}

export function OfficialBadge({ sev, size = 16, label }: { sev: Severity; size?: number; label?: string }) {
  const w = badgeWidth(sev), p = badgePaths(sev);
  return (
    <svg className={`obadge os${sev}`} width={(w * size) / BADGE_H} height={size} viewBox={`0 0 ${w} ${BADGE_H}`} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
      {label && <title>{label}</title>}
      <path className="ob" d={p.body} /><path className="om" d={p.marks} />
    </svg>
  );
}

export function OfficialLine({ id }: { id: number }) {
  const m = useOfficial()?.by.get(id)?.[0];
  return m ? <small className="oline"><OfficialBadge sev={m.sev} size={15} /><span><span className="sr">, </span>{officialName(m.sev)}</span></small> : null;
}
export function OfficialMark({ id }: { id: number }) {
  const m = useOfficial()?.by.get(id)?.[0];
  return m ? <OfficialBadge sev={m.sev} size={17} label={officialName(m.sev)} /> : null;
}

const SHOWN = 3;
function Item({ m }: { m: Message }) {
  return (
    <li>
      <OfficialBadge sev={m.sev} size={22} />
      <div>
        <b>{officialName(m.sev)}</b>
        <span>{m.name}</span>
        <small>{sinceText(m).split(" · ").map((t, i) => <span key={t}>{i > 0 && " · "}<i>{t}</i></span>)}</small>
        <a href={officialPage(m.code)}>Official page<span className="sr">: {m.name}</span>&nbsp;›</a>
      </div>
    </li>
  );
}
export function OfficialMessages({ ms, at }: { ms: Message[]; at: number }) {
  return (
    <>
      <ul>{ms.slice(0, SHOWN).map((m) => <Item key={m.code} m={m} />)}</ul>
      {ms.length > SHOWN && <details><summary>{ms.length - SHOWN} more</summary><ul>{ms.slice(SHOWN).map((m) => <Item key={m.code} m={m} />)}</ul></details>}
      <p>Checked {localTime(at)}</p>
    </>
  );
}
export function OfficialBlock({ id }: { id: number }) {
  const o = useOfficial(), ms = o?.by.get(id);
  return (
    <div aria-live="polite">
      {o && ms && (
        <section className="oblock" tabIndex={-1} aria-label="Environment Agency messages in force">
          <OfficialMessages ms={ms} at={o.at} />
        </section>
      )}
    </div>
  );
}
