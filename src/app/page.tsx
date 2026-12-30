import type { Metadata } from "next";
import { preconnect, preload } from "react-dom";
import MapHome from "@/components/map/MapHome";
import { getLatest, getMap, hasData, labelsOf } from "@/lib/data";
import { gaugeStates, panelLists } from "@/lib/gaugestate";
import { HOME_VIEW } from "@/lib/mapview";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "River levels and 3-day forecast map, England and Wales",
  description: "Map of current river levels in England and Wales, which rivers are rising, and where levels could go above Raised, High or Very high over the next 3 days.",
  path: "/",
});

const FIRST_ROWS = 5;

export default function HomePage() {
  // crossOrigin "anonymous" matches the mode of the later fetch(), so the preloads are reused.
  preload("/data/v1/map.json", { as: "fetch", crossOrigin: "anonymous" });
  preload("/data/v1/hourly/latest.json", { as: "fetch", crossOrigin: "anonymous" });
  preconnect("https://tiles.openfreemap.org", { crossOrigin: "anonymous" });
  const map = hasData() ? getMap() : null;
  if (!map) {
    return <div className="wrap"><h1 className="sr">River level outlook map</h1><p className="note">No outlook has been published yet.</p></div>;
  }
  const latest = getLatest();
  const lists = panelLists(map.gauges, gaugeStates(map, undefined, null), HOME_VIEW.bounds, HOME_VIEW.center, null);
  const first = { rising: lists.rising.slice(0, FIRST_ROWS), high: lists.high.slice(0, FIRST_ROWS) };
  const thresholds = latest.thresholds.map((t) => ({ key: t.key, label: t.label, days_per_year: t.days_per_year }));
  return <MapHome days={map.days} labels={labelsOf(latest)} thresholds={thresholds} first={first} observedTo={latest.observed_to} />;
}
