import type { Metadata } from "next";
import { notFound } from "next/navigation";
import "@/components/river/river.css";
import RiverView from "@/components/river/RiverView";
import StaleBanner from "@/components/StaleBanner";
import { getStation, hasData } from "@/lib/data";
import { orderedOf } from "@/lib/riverpages";
import { getRiverEntries, placeName, riverRows } from "@/lib/riverdata";
import { pageMeta, riverDescription, riverHeading, riverTitle } from "@/lib/seo";

export const dynamicParams = false;

export function generateStaticParams() {
  return hasData() ? getRiverEntries().flatMap((r) => (r.slug ? [{ slug: r.slug }] : [])) : [];
}

function load(slug: string) {
  const r = getRiverEntries().find((e) => e.slug === slug);
  if (!r) return null;
  const gauges = r.g.map((id) => getStation(String(id))!).filter(Boolean);
  const heading = riverHeading(r.name, r.place, gauges.map((d) => d.station));
  return { r, gauges, heading, ordered: orderedOf(r) === r.g.length };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const x = load(slug);
  if (!x) return { title: "River" };
  return pageMeta({
    title: riverTitle(x.heading, x.gauges.length, x.ordered),
    description: riverDescription(x.heading, x.gauges.map((d) => placeName(d.station)), x.ordered),
    path: `/river/${slug}`,
  });
}

export default async function RiverPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const x = load(slug);
  if (!x) notFound();
  const { r, heading } = x;
  const data = riverRows(r);

  return (
    <>
      <StaleBanner observedTo={data.observedTo} />
      <div className="rv-head"><h1>{heading}</h1></div>
      <RiverView data={data} slug={slug} name={heading} />
    </>
  );
}
