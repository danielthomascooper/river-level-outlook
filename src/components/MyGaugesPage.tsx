"use client";
import { useEffect, useState } from "react";
import SiteSearch from "@/components/SiteSearch";
import GaugeBlock from "@/components/GaugeBlock";
import { useLatest } from "@/components/gaugeData";
import { useMine } from "@/components/useMine";
import { fmtDateTime } from "@/lib/format";
import { decodeShare, encodeShare, merge, type Mine } from "@/lib/mine";
import { labelsOf } from "@/lib/types";

export default function MyGaugesPage() {
  const mine = useMine();
  const latest = useLatest();
  const [incoming, setIncoming] = useState<Mine | null>(null);
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const read = () => setIncoming(location.hash.length > 1 ? decodeShare(location.hash) : null);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  const ignore = () => { history.replaceState(null, "", location.pathname); setIncoming(null); };
  const add = () => { if (incoming) merge(incoming); ignore(); };
  const share = async () => {
    const url = `${location.origin}/my#${encodeShare()}`;
    setLink(url);
    try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setCopied(false); }
  };
  const nLevels = (m: Mine) => Object.values(m.levels).reduce((n, l) => n + l.length, 0);
  const labels = latest.state === "ok" ? labelsOf(latest.data) : null;

  return (
    <>
      <h1>My gauges</h1>
      {latest.state === "ok" && <p className="issued">Issued {fmtDateTime(latest.data.generated_at)}</p>}
      {incoming && (
        <section className="importbox" aria-labelledby="imp-h">
          <h2 id="imp-h">A shared list</h2>
          <p>{incoming.gauges.length} {incoming.gauges.length === 1 ? "gauge" : "gauges"} and {nLevels(incoming)} {nLevels(incoming) === 1 ? "level" : "levels"}.</p>
          <p className="links"><button type="button" className="btn" onClick={add}>Add to this device</button>
            <button type="button" className="btn" onClick={ignore}>Ignore</button></p>
        </section>
      )}
      {mine.gauges.length === 0 ? (
        <section>
          <p>No saved gauges yet.</p>
          <SiteSearch />
        </section>
      ) : (
        <>
          <p className="links noprint">
            <button type="button" className="btn" onClick={() => window.print()}>Print</button>
            <button type="button" className="btn" onClick={share}>Copy a link to share this list</button>
          </p>
          {link && (
            <p className="noprint">
              {copied ? "Link copied. " : "Copy this link: "}
              <input type="text" readOnly value={link} aria-label="Link to share this list" className="sharelink" onFocus={(e) => e.currentTarget.select()} />
            </p>
          )}
          <ul className="plain gauges">
            {mine.gauges.map((id) => <GaugeBlock key={id} id={id} labels={labels} levels={mine.levels[String(id)]} withRemove />)}
          </ul>
        </>
      )}
    </>
  );
}
