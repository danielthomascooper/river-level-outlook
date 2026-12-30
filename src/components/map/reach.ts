"use client";
import { NOW_TEXT, stationTitle } from "@/lib/format";
import type { MapGauge } from "@/lib/mapview";
import { bare, riverOf } from "@/lib/riverpages";
import { loadRiverEntries } from "./mapData";
import type { ReachEnd } from "./ReachChart";

const div = (cls: string, text?: string) => { const d = document.createElement("div"); d.className = cls; if (text) d.textContent = text; return d; };

export function reachPopup(u: MapGauge | undefined, d: MapGauge | undefined, n: number, fitted: boolean, at: [number, number], view: (id: number) => void): { el: HTMLElement; close: () => void } {
  const box = div("pop reach"), one = !u !== !d, own = u ?? d;
  const b = document.createElement("b"); b.textContent = own?.r ? bare(own.r) : "River between gauges";
  const line = div("rc-line");
  line.append(div("", `${one ? "Estimated from one gauge" : fitted ? "Last 24 h, estimated" : "Now, estimated"}: ${NOW_TEXT[["normal", "raised", "high", "very_high"][n] ?? "normal"]}`));
  const slot = div("rchart");
  box.append(b, line, slot);
  let closed = false, unmount: (() => void) | null = null;
  if (own) loadRiverEntries().then((es) => {
    const r = riverOf(es, own.id);
    if (closed || !r) return;
    if (r.place) b.textContent = r.label;
    if (!r.slug) return;
    const a = document.createElement("a");
    a.href = `/river/${r.slug}`; a.textContent = "River page ›"; a.setAttribute("aria-label", `River page: ${r.label}`);
    line.append(a);
  }).catch(() => {});
  const ends: (ReachEnd & { g: MapGauge })[] = [];
  for (const [word, g] of [["Upstream", u], ["Downstream", d]] as const) {
    if (g) ends.push({ id: g.id, title: g.n ?? stationTitle({ river: g.r, name: g.n, id: g.id }), word, g });
  }
  const rows = () => {
    for (const e of ends) {
      const row = div("rrow"), v = document.createElement("button");
      v.type = "button"; v.className = "rc-view"; v.textContent = "View gauge"; v.setAttribute("aria-label", `View gauge: ${e.title}`);
      v.onclick = () => view(e.id);
      row.append(`${e.word}: ${e.title} `, v);
      box.append(row);
    }
  };
  const kx = Math.cos((at[1] * Math.PI) / 180);
  const dist = (g: MapGauge) => ((g.lon - at[0]) * kx) ** 2 + (g.lat - at[1]) ** 2;
  const first = ends.length > 1 && dist(ends[1].g) < dist(ends[0].g) ? 1 : 0;
  if (ends.length) {
    slot.setAttribute("aria-busy", "true");
    import("./ReachChart").then((m) => {
      if (closed) return;
      slot.removeAttribute("aria-busy");
      unmount = m.mountReachChart(slot, ends.map(({ id, title, word }) => ({ id, title, word })), first, view);
    }).catch(() => { slot.remove(); rows(); });
  } else slot.remove();
  return { el: box, close: () => { closed = true; const f = unmount; unmount = null; if (f) setTimeout(f, 0); } };
}
