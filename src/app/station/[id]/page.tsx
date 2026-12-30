import type { Metadata } from "next";
import { notFound } from "next/navigation";
import "@/components/gauge/gauge.css";
import MyLevels from "@/components/MyLevels";
import ChancesTable from "@/components/gauge/ChancesTable";
import GaugeView, { type GaugeViewProps } from "@/components/gauge/GaugeView";
import HeldView from "@/components/gauge/HeldView";
import { levelRows, LevelsTable, NearbyList } from "@/components/gauge/Levels";
import Mark from "@/components/gauge/Mark";
import { OfficialBlock } from "@/components/official";
import Unusual from "@/components/gauge/Unusual";
import { IfLive } from "@/components/RelDay";
import ShareButton from "@/components/ShareButton";
import StarButton from "@/components/StarButton";
import StaleBanner from "@/components/StaleBanner";
import { getHistory, getLatest, getOfficial, getStation, getStations, hasData, labelsOf, type Accuracy, type ThresholdKey } from "@/lib/data";
import { controlledM, thrOf } from "@/lib/controlled.mjs";
import { gaugeCodes } from "@/lib/mapcode.mjs";
import { dayWindow, fmtDateTime, fmtDay, heldLine, stationTitle } from "@/lib/format";
import { heldShort } from "@/lib/held";
import { feedOf } from "@/lib/live";
import { neighbours } from "@/lib/mapview";
import { getRiverEntries } from "@/lib/riverdata";
import { gaugeDescription, gaugeTitle, pageMeta } from "@/lib/seo";
import { peakLabel } from "@/lib/when";

export const dynamicParams = false;

export function generateStaticParams() {
  return hasData() ? getStations().map((s) => ({ id: String(s.id) })) : [];
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const d = getStation(id);
  if (!d) return { title: "Gauge" };
  const leads = d.forecast?.leads ?? [];
  return pageMeta({ title: gaugeTitle(d.station, leads), description: gaugeDescription(d.station, leads), path: `/station/${d.station.id}` });
}

const inside = (k: number) => (k === 0 ? "was never inside our range" : `was inside our range ${k === 1 ? "once" : k === 2 ? "twice" : `${k} times`}`);
const cm = (v: number | null | undefined) => (v === null || v === undefined ? "–" : `${v < 10 ? v.toFixed(1) : Math.round(v)} cm`);

function Trust({ a, labels, href }: { a: Accuracy; labels: Record<ThresholdKey, string>; href: string }) {
  const e = a.err_cm, n = a.naive_err_cm;
  return (
    <details className="acc">
      <summary>{a.grade === "limited" ? "Limited accuracy" : "No chances shown here"}</summary>
      {a.grade === "limited" && <p>In testing, the forecast here followed the river&apos;s rises and falls poorly, or did no better than assuming the level stays the same. Treat it as a rough guide.</p>}
      {!a.chances && (
        <p>
          No chance of going above {labels.q90}, {labels.q95} or {labels.q99} is shown here.{" "}
          {a.kind === "thames_lock" ? "At the Thames locks our forecast of high levels was no better than assuming no change."
            : a.kind === "rescaled" ? `This gauge's height scale changed in ${a.rescaled_year ?? "the past"}, so its record is treated more cautiously.`
            : "They were not reliable enough at this gauge."}
        </p>
      )}
      <p>Average error 1, 2 and 3 days ahead: {cm(e[0])}, {cm(e[1])}, {cm(e[2])} (assuming no change: {cm(n[0])}, {cm(n[1])}, {cm(n[2])}), {a.tested}. <a href={href}>Accuracy&nbsp;›</a></p>
    </details>
  );
}

export default async function StationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = getStation(id);
  if (!d) notFound();
  const latest = getLatest();
  const s = d.station;
  const labels = labelsOf(latest);
  const title = stationTitle(s);
  const held = s.status === "held";
  const levelOnly = s.engine === "level_only";
  const noCh = s.accuracy?.chances === false;
  const leads = held ? [] : d.forecast?.leads ?? [];
  const controlled = controlledM(s.id) !== null;
  const official = getOfficial(s.id);
  const history = getHistory(s.id);
  const accHref = s.source === "nrw" ? "/accuracy#wales" : s.tier === "new" ? "/accuracy#newer" : "/accuracy";
  const tr = d.track_record;
  const tested = tr && tr.n >= 30 && (tr.in90_raised_n ?? 0) >= 3;
  const hl = held ? heldLine(s) : null;
  const trust = !held && s.accuracy && (s.accuracy.grade === "limited" || !s.accuracy.chances) ? s.accuracy : null;

  const nowM = s.level_now_m ?? d.forecast?.level_now_m ?? null;
  const rows = levelRows(s, latest.thresholds, official, !held && nowM !== null ? { name: peakLabel(latest.observed_to), m: nowM } : null);

  const days = latest.lead_days.map((l) => l.date);
  const codesOf = (x: ReturnType<typeof getStation>) => gaugeCodes(x?.station ?? { status: "held" }, x?.forecast, latest.lead_days);
  const rivers = getRiverEntries();
  const nb = neighbours(rivers, s.id);
  const river = rivers.find((r) => r.slug && r.g.includes(s.id)) ?? null;
  const other = (gid: number | null) => {
    if (gid === null) return null;
    const x = getStation(String(gid));
    return { id: gid, name: x ? x.station.name ?? stationTitle(x.station) : `Gauge ${gid}`, codes: codesOf(x) };
  };
  const up = nb ? other(nb.up) : null, down = nb ? other(nb.down) : null;
  const known = nb ? (nb.river.est ? nb.river.o ?? 0 : nb.river.g.length) : 0;
  const mapHref = s.lat !== null && s.lon !== null ? `/?g=${s.id}#10/${s.lat}/${s.lon}` : `/?g=${s.id}`;
  const near = (s.nearby ?? []).map((n) => {
    const x = getStation(String(n.id));
    return { ...n, codes: codesOf(x) };
  });

  const observed = d.observed.filter((o) => o.level_max_m !== null).map((o) => ({ date: o.date, m: o.level_max_m as number }));
  const view: GaugeViewProps = {
    id: s.id,
    thr: thrOf(s.id, s.thresholds_m),
    record: s.record_m !== null ? { m: s.record_m, date: s.record_date } : null,
    daily: { m: held ? null : s.level_now_m ?? null, observedTo: latest.observed_to },
    observed,
    leads,
    held: hl ? { head: hl.head, why: hl.why, faulty: hl.group === "Sensor faults" || /looked wrong/.test(s.held_reason ?? "") } : null,
    heldSince: held ? s.held_since ?? null : null,
    chances: !noCh,
    generatedAt: latest.generated_at,
    liveUrl: s.ea_live_url ?? null,
    nearest: near[0] ? { id: near[0].id, title: near[0].title } : null,
    codes: codesOf(d),
    days,
    feed: held ? null : feedOf(s),
  };

  return (
    <>
      <noscript><style>{".gv [style*='visibility:hidden']{visibility:visible!important}.gv .tl-room{display:none}"}</style></noscript>
      <StaleBanner observedTo={latest.observed_to} />
      <div className="gpage">
      <div className="gv">
        <nav className={up && down ? "gv-strip both" : "gv-strip"} aria-label={nb ? `River ${nb.river.name}` : "Map"}>
          {nb ? (
            <>
              <span className="rs-river"><a href={`/river/${river!.slug}`}>River {nb.river.name}</a> <span className="rs-pos">{nb.river.g.indexOf(s.id) + 1} of {known}</span></span>
              {up && <a className="rs-g rs-up" href={`/station/${up.id}`}><span aria-hidden="true">‹</span><span className="sr">Upstream: </span><Mark id={up.id} codes={up.codes} days={days} /><span className="rs-n">{up.name}</span></a>}
              <span className="rs-sp" />
              {down && <a className="rs-g rs-down" href={`/station/${down.id}`}><span className="sr">Downstream: </span><span className="rs-n">{down.name}</span><Mark id={down.id} codes={down.codes} days={days} /><span aria-hidden="true">›</span></a>}
            </>
          ) : (
            <>
              {river && <span className="rs-river"><a href={`/river/${river.slug}`}>River {river.name}</a></span>}
              <a className="rs-g" href={mapHref}><span aria-hidden="true">‹</span> Map</a>
            </>
          )}
        </nav>
        <div className="gv-title"><h1>{title}</h1><StarButton id={s.id} title={title} compact /><ShareButton id={s.id} title={title} /></div>
        {held ? <HeldView {...view} why={heldShort(s, false)} whyDaily={heldShort(s, true)} /> : <GaugeView {...view} />}
        {/* Rendered in two places and shown in one, so its late arrival does not move what is being read. */}
        {s.source !== "nrw" && <div className="owide"><OfficialBlock id={s.id} /></div>}
      </div>

      <div className="gbelow">
        {history && !view.held?.faulty && <Unusual hist={history} view={view} />}
        <section className="gsec" aria-labelledby="lv-h">
          <h2 id="lv-h">Levels</h2>
          <LevelsTable rows={rows} />
        </section>
        {s.source !== "nrw" && <div className="onarrow"><OfficialBlock id={s.id} /></div>}

        <section className="gsec" aria-labelledby="nb-h">
          <h2 id="nb-h">Nearby</h2>
          {near.length > 0 && <NearbyList near={near} mark={(id) => <Mark id={id} codes={near.find((n) => n.id === id)!.codes} days={days} size={18} />} />}
          <p className="glinks">
            {s.ea_live_url && <a className="btn" href={s.ea_live_url}>Live level ›</a>}
            <a className="btn" href={s.source === "nrw" ? "https://flood-warning.naturalresources.wales/" : "https://check-for-flooding.service.gov.uk/"}>Official warnings ›</a>
          </p>
        </section>
        <MyLevels id={s.id} leads={leads} held={held} noChances={noCh} govOffset={s.gov_offset_m}
          context={{ thr: view.thr, recent: observed, usual: history?.usual ?? null }} />
      </div>
      </div>

      <details className="group">
        <summary>Details</summary>
        {!held && !noCh && !controlled && <ChancesTable id={s.id} leads={leads} chances={!noCh} />}
        {!held && (
        <div className="gacc">
          {!levelOnly && !(controlled && tr && !tested) && (
            <p className="record">
              {!tr ? "No forecasts have been scored here yet."
                : tested ? <>On {tr.in90_raised_n} high-water days here, the peak {inside(tr.in90_raised_k ?? 0)}.</>
                : <>Not yet tested on high water here: {tr.raised_days === 0 ? "none" : tr.raised_days} of the {tr.n} days scored {tr.raised_days === 1 ? "was" : "were"} above {labels.q90}.</>}
              {" "}<a href={accHref}>Accuracy&nbsp;›</a>
            </p>
          )}
          {levelOnly && <p className="standin">Flow readings are missing here, so this forecast uses level and rain only.</p>}
          {trust && !noCh && <Trust a={trust} labels={labels} href={accHref} />}
        </div>
      )}

        {leads.length > 0 && (
          <>
            <table className="pct">
              <caption className="sub">Forecast daily peak (m) at each percentile. 5% means a 1 in 20 chance of being lower.</caption>
              <thead><tr><th scope="col">Day</th>{(["q05", "q25", "q50", "q75", "q95", "q99"] as const).map((k) => <th key={k} scope="col" className="num">{k.slice(1).replace(/^0/, "")}%</th>)}<th scope="col" className="num">Wettest scenario</th></tr></thead>
              <tbody>
                {leads.map((l) => (
                  <IfLive key={l.lead} date={l.date}><tr><th scope="row">{fmtDay(l.date)}</th>
                    {(["q05", "q25", "q50", "q75", "q95", "q99"] as const).map((k) => <td key={k} className="num">{l.quantiles_m[k]?.toFixed(2) ?? "–"}</td>)}
                    <td className="num">{l.envelope_m?.toFixed(2) ?? "–"}</td>
                  </tr></IfLive>
                ))}
              </tbody>
            </table>
            <p className="sub">Wettest scenario: the level with the wettest of the five rainfall forecasts used. It is not a prediction, and much less likely than the 9 in 10 range.</p>
            <p className="sub">Each day is the highest level from {dayWindow(leads[0].date)}.</p>
          </>
        )}
        <dl className="kv">
          <dt>Daily forecast</dt><dd>Issued {fmtDateTime(latest.generated_at)}</dd>
          <dt>Hourly forecast</dt><dd>Experimental: the next 72 hours, four times a day, where the hourly files hold this gauge</dd>
          <dt>{s.source === "nrw" ? "Natural Resources Wales name" : "Environment Agency name"}</dt><dd>{[s.ea_river, s.ea_name].filter(Boolean).join(" at ") || "–"}</dd>
          {s.ea_ref && <><dt>Station reference</dt><dd>{s.ea_ref}</dd></>}
          {s.region && <><dt>Region</dt><dd>{s.region}</dd></>}
          <dt>{controlled ? "Usual range" : <>{labels.q90}, {labels.q95}, {labels.q99}</>} from</dt>
          <dd>{s.source === "nrw" ? `readings since February ${s.levels_from}, the earliest published; they will move as the record grows`
            : s.provisional ? <><a href="https://riverlevels.uk/">RiverLevels.uk</a> daily records for {s.levels_from} to 2025</>
            : s.levels_from ? `this gauge's record for ${s.levels_from} to 2025` : "this gauge's record for 1970 to 2025"}</dd>
        </dl>
      </details>
    </>
  );
}
