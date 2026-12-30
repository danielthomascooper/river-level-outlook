"use client";
import "@/components/gauge/unusual.css";
import { useGaugeView, type GaugeViewProps } from "@/components/gauge/GaugeView";
import { hourlySeries, mergeSeries } from "@/lib/live";
import { unusual, type History } from "@/lib/unusual";

const pc = (v: number) => `${(100 * v).toFixed(1)}%`;
const whole = (t: string) => t.replace(/(\d) m\b/g, "$1\u00a0m").replace(/(\d)–/g, "$1\u2060–\u2060");

export default function Unusual({ hist, view }: { hist: History; view: GaugeViewProps }) {
  const { ready, now, a, drawH, td } = useGaugeView(view);
  const u = unusual({
    hist, thr: view.thr, observed: view.observed, level: a.level?.m ?? null,
    readings: mergeSeries(hourlySeries(drawH?.obs), td.live ?? []),
    forecast: view.chances && !a.stale ? a.cards.flatMap((c) => (c.lo === null || c.hi === null ? []
      : [{ when: c.label.replace(/^To/, "to"), m: c.m, lo: c.lo, hi: c.hi }])) : [],
  }, now);
  if (!u) return null;
  const s = u.strip;
  return (
    <section className="gsec un" aria-labelledby="un-h" style={ready ? undefined : { visibility: "hidden" }}>
      <h2 id="un-h">How unusual</h2>
      {u.facts.filter((f) => f.lead).map((f) => <p key={f.text} className="un-lead">{whole(f.text)}</p>)}
      <div className="un-strip" role="img" aria-label={s.text}>
        <span className="un-now" style={{ left: pc(s.now) }}><span className={s.now < 0.08 ? "l" : s.now > 0.92 ? "r" : undefined}>Now</span></span>
        <span className="un-track">
          {s.usual && <span className="un-usual" style={{ left: pc(s.usual[0]), width: pc(s.usual[1] - s.usual[0]) }} />}
          {s.marks.map((m) => <i key={m.at} style={{ left: pc(m.at) }} />)}
          <b style={{ left: pc(s.now) }} />
        </span>
        <span className="un-years">{s.marks.map((m) => <span key={m.at} className={m.at > 0.92 ? "r" : undefined} style={{ left: pc(m.at) }}>{m.year}</span>)}</span>
      </div>
      <ul className="un-facts">
        {u.facts.filter((f) => !f.lead).map((f) => <li key={f.text}>{f.usual && <i aria-hidden="true" />}{whole(f.text)}</li>)}
      </ul>
    </section>
  );
}
