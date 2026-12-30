import type { MetadataRoute } from "next";
import { getLatest, getStations, hasData } from "@/lib/data";
import { getRiverEntries } from "@/lib/riverdata";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const issued = hasData() ? getLatest().generated_at : undefined;
  const gauges = hasData() ? getStations().map((s) => `/station/${s.id}`) : [];
  const rivers = hasData() ? getRiverEntries().flatMap((r) => (r.slug ? [`/river/${r.slug}`] : [])) : [];
  return [
    ...["/", ...gauges, ...rivers].map((p) => ({ url: `${SITE_URL}${p}`, lastModified: issued })),
    ...["/rivers", "/accuracy", "/about"].map((p) => ({ url: `${SITE_URL}${p}` })),
  ];
}
