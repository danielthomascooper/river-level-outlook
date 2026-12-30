import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import StaleBanner from "@/components/StaleBanner";
import { getLatest, getStations, hasData } from "@/lib/data";
import { fmtDateTime, heldLine, heldText, NO_DAILY_TODAY, stationTitle } from "@/lib/format";
import { NO_CHANCES, NO_DAILY } from "@/lib/mapview";
import { FEEDBACK_URL } from "@/lib/site";

export const metadata: Metadata = pageMeta({
  title: "About the river level forecasts",
  description: "What the river level forecasts for England and Wales show, how Raised, High and Very high are set for each gauge, which gauges have no forecast today, and where the data come from.",
  path: "/about",
});

function LatestRun() {
  if (!hasData()) return <p>No outlook has been published yet.</p>;
  const latest = getLatest();
  const next = new Date(Date.parse(latest.observed_to) + 24.75 * 3600e3).toISOString();
  const stations = getStations();
  const held = stations.filter((s) => s.status === "held").map((s) => ({ s, h: heldLine(s) }));
  const noChances = stations.filter((s) => s.status === "forecast" && s.accuracy?.chances === false).length;
  const groups = new Map<string, typeof held>();
  for (const x of held) (groups.get(x.h.group) ?? groups.set(x.h.group, []).get(x.h.group)!).push(x);
  return (
    <>
      <StaleBanner observedTo={latest.observed_to} />
      <dl className="kv">
        <dt>Issued</dt><dd>{fmtDateTime(latest.generated_at)}</dd>
        <dt>Readings up to</dt><dd>{fmtDateTime(latest.observed_to)}</dd>
        <dt>Next issue</dt><dd>about {fmtDateTime(next)}</dd>
        <dt>Gauges forecast</dt><dd>{latest.n_forecast + (latest.n_new_forecast ?? 0)}</dd>
        <dt>{NO_CHANCES}</dt><dd>{noChances}</dd>
        <dt>{NO_DAILY}</dt><dd>{held.length}</dd>
      </dl>
      {[...groups].sort((a, b) => b[1].length - a[1].length).map(([g, xs]) => (
        <details key={g} className="group">
          <summary>{g} ({xs.length})</summary>
          <ul className="plain">
            {xs.sort((a, b) => stationTitle(a.s).localeCompare(stationTitle(b.s))).map(({ s, h }) => (
              <li key={s.id}><a href={`/station/${s.id}`}>{stationTitle(s)}</a>{g === "Sensor faults" || h.head !== NO_DAILY_TODAY ? <span className="sub"> · {heldText(h)}</span> : null}</li>
            ))}
          </ul>
        </details>
      ))}
    </>
  );
}

export default function AboutPage() {
  return (
    <>
      <h1>About</h1>
      <p>
        An independent research outlook of river levels in England and Wales. It is not a flood warning service and is not produced
        or endorsed by the Environment Agency, Natural Resources Wales, the Met Office or the Flood Forecasting Centre. For official
        flood warnings go to <a href="https://check-for-flooding.service.gov.uk/">check-for-flooding.service.gov.uk</a> (in Wales,{" "}
        <a href="https://flood-warning.naturalresources.wales/">flood-warning.naturalresources.wales</a>) or call Floodline on{" "}
        <a href="tel:03459881188">0345 988 1188</a> (24 hours). If you are in danger, call 999. If this site and an official
        warning disagree, follow the official warning.
      </p>
      <p>Made by <a href="https://www.habrt.com">habrt</a>.</p>

      <h2>What it forecasts</h2>
      <p>
        For each gauge, the chance that the day&apos;s highest river level goes above three levels that are normal for that
        river: <b>Raised</b>, <b>High</b> and <b>Very high</b>, which the daily peak went above on about 36, 18 and 4 days a year
        over 1970 to 2025. <b>These are how often the river gets this high, not flood levels.</b> At some places Very high is still
        within the banks; at others, flooding starts below Raised. They are not the Environment Agency&apos;s flood alerts and
        warnings. Rivers have been higher more often in recent years: across the main gauges the three levels were passed on about
        43, 22 and 5 days a year in 2015 to 2025, and each gauge&apos;s page shows its own figures.
      </p>
      <p>
        Where the level hardly moves (Raised and Very high under 15 cm apart), because a lock or weir holds it or springs feed it
        steadily, the gauge is marked <b>Steady level</b> and given none of the three. It is flagged only when it is, or
        within 24 hours may be, above its usual range: over the Environment Agency&apos;s level for possible property
        flooding, or, without one within its record, over a height its daily peak passes on about 1 day in 1,000.
      </p>
      <p>
        Each day runs from 09:00 to 09:00 GMT (10:00 to 10:00 in summer time), as UK river and rain records do. The outlook is
        issued each morning, shortly after the day closes. Where a gauge has no newer hourly reading, its level now on the map,
        and &ldquo;Peak to 09:00&rdquo; on its page, is the highest level in the day that has just closed.
      </p>

      <h2>How it works</h2>
      <p>
        Every morning the latest river levels, flows and rain-gauge totals are collected from the Environment Agency and Natural
        Resources Wales, together with the NOAA GEFS and Met Office 2 km rainfall forecasts for the next three days. A model trained
        on 40 years of river records turns them into a range of likely peak levels for each of the next three days, and from that
        range the chance of passing each level. Readings that look faulty are removed first, and gauges whose sensors look broken
        are held back.
      </p>
      <p>
        At most gauges the same model also forecasts each hour of the next three days, four times a day. Between
        forecasts, a gauge&apos;s hourly line is adjusted in the browser to its latest reading; its chances and flags are not. This hourly
        forecast is experimental.
      </p>
      <p>
        About 1,100 of the gauges have no flow record, so their forecast works from recent levels and nearby rain alone, and they
        have a much shorter live record. Each carries its own accuracy grade, and at some the forecast level is shown without
        chances. Their levels come from each gauge&apos;s own record, which often starts in the 1990s. <a href="/accuracy#newer">Accuracy ›</a>
      </p>
      <p>
        The gauges in Wales are run by Natural Resources Wales, which publishes their readings only from February 2024, so their
        Raised, High and Very high rest on under three years of record and will move as it grows. <a href="/accuracy#wales">Accuracy ›</a>
      </p>

      <h2 id="latest">Latest run</h2>
      <LatestRun />

      <h2 id="sources">Sources and privacy</h2>
      <p>
        No cookies. Page views and page speed are measured by Vercel Web Analytics and Speed Insights, which set no cookies and keep no personal identifiers. The map&apos;s background comes from OpenFreeMap, and the map, a gauge&apos;s page and My gauges
        fetch the flood alerts and warnings in force, and a gauge&apos;s latest readings, from the Environment Agency; both see your IP address as any website does. Gauges and levels you save stay in this browser.{FEEDBACK_URL && <> <a href={FEEDBACK_URL}>Send feedback</a>.</>}
      </p>
      <p>The data behind every page are open JSON, starting at <a href="/data/v1/latest.json">/data/v1/latest.json</a>.</p>
      <ul>
        <li>Environment Agency Hydrology API: river level, flow and rain-gauge data. Contains public sector information licensed under the Open Government Licence v3.0.</li>
        <li>Environment Agency Real Time flood-monitoring API: the latest 15-minute river levels, the flood alerts and warnings in force in England, and the areas they are for. An area on the map is where the Environment Agency&apos;s message applies, not where there is flooding; its shape is simplified. This uses Environment Agency flood and river level data from the real-time data API (Beta). Flood Alert Areas and Flood Warning Areas © Environment Agency copyright and/or database right 2026. All rights reserved. Contains public sector information licensed under the Open Government Licence v3.0.</li>
        <li>Natural Resources Wales Telemetry API: river level and rain-gauge data in Wales. Contains Natural Resources Wales information © Natural Resources Wales and Database Right. All rights Reserved. Open Government Licence v3.0.</li>
        <li>NOAA Global Ensemble Forecast System (GEFS), via the NOAA Open Data Dissemination Program: rainfall forecasts.</li>
        <li>Met Office UK 2 km forecast (UKV), via the Met Office open data on AWS: rainfall forecasts. British Crown copyright, the Met Office, CC BY-SA 4.0.</li>
        <li>CAMELS-GB (UK Centre for Ecology &amp; Hydrology) and HadUK-Grid (Met Office), Open Government Licence: model training and gauge names.</li>
        <li>Environment Agency flood alert and property-flooding levels for each gauge, from its Check for flooding pages. Contains public sector information licensed under the Open Government Licence v3.0.</li>
        <li>RiverLevels.uk: historical daily river levels, for the provisional Raised, High and Very high heights of gauges marked provisional. <a href="https://creativecommons.org/licenses/by-sa/2.0/uk/">CC BY-SA 2.0 UK: England &amp; Wales</a>; the levels contain Environment Agency data © Crown copyright, Open Government Licence v3.0.</li>
        <li>OS Open Rivers, for the river lines between gauges on the map. Contains OS data © Crown copyright and database right 2026.</li>
        <li>Map data © OpenStreetMap contributors; map tiles by OpenFreeMap. Place and postcode search: GeoNames (CC BY 4.0).</li>
      </ul>
    </>
  );
}
