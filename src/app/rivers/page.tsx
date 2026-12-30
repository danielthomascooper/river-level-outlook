import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { getStations, hasData } from "@/lib/data";
import { stationTitle } from "@/lib/format";
import { getRiverEntries } from "@/lib/riverdata";
import { orderedOf, type RiverEntry } from "@/lib/riverpages";

export const metadata: Metadata = pageMeta({
  title: "Rivers A to Z: river level gauges in England and Wales",
  description: "Every river in England and Wales with a gauge on this site, A to Z, with its gauges listed from source to mouth. Each has its current river level and any forecast.",
  path: "/rivers",
});

export default function RiversPage() {
  const index = hasData() ? getRiverEntries() : [];
  if (!index.length) return <p className="note">No outlook has been published yet.</p>;
  const names = new Map(getStations().map((s) => [s.id, s]));
  const place = (id: number) => { const s = names.get(id); return s ? s.name ?? stationTitle(s) : `Gauge ${id}`; };
  const unnamed = [...names.values()].filter((s) => !s.river).sort((a, b) => place(a.id).localeCompare(place(b.id), "en"));
  const letters = new Map<string, RiverEntry[]>();
  for (const r of index) {
    const k = /[a-z]/i.test(r.label[0]) ? r.label[0].toUpperCase() : "#";
    (letters.get(k) ?? letters.set(k, []).get(k)!).push(r);
  }
  return (
    <>
      <h1>Rivers A to Z</h1>
      <nav className="letters" aria-label="Letters">
        {[...letters.keys()].map((k) => <a key={k} href={`#letter-${k}`}>{k}</a>)}
      </nav>
      {[...letters].map(([k, rivers]) => (
        <section key={k} aria-labelledby={`letter-${k}`} className="rletter">
          <h2 id={`letter-${k}`}>{k}</h2>
          {rivers.map((r) => {
            const known = orderedOf(r);
            const link = (id: number) => <li key={id}><a href={`/station/${id}`}>{place(id)}</a></li>;
            return (
              <div key={r.id} id={r.id} className="rriver">
                <h3><a href={r.slug ? `/river/${r.slug}` : `/station/${r.g[0]}`}>{r.label}</a></h3>
                {known > 0 && <ol className="rgauges">{r.g.slice(0, known).map(link)}</ol>}
                {known < r.g.length && <ul className="rgauges loose">{r.g.slice(known).map(link)}</ul>}
              </div>
            );
          })}
        </section>
      ))}
      {unnamed.length > 0 && (
        <section aria-labelledby="unnamed" className="rletter">
          <h2 id="unnamed">River not named</h2>
          <ul className="rgauges">{unnamed.map((s) => <li key={s.id}><a href={`/station/${s.id}`}>{place(s.id)}</a></li>)}</ul>
        </section>
      )}
    </>
  );
}
