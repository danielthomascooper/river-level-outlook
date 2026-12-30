import { hasData } from "@/lib/data";
import { getRiverEntries, riverMap, riverRows } from "@/lib/riverdata";
import { findRiver, riverKey } from "@/lib/riverpages";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return hasData() ? getRiverEntries().flatMap((r) => [{ file: `${riverKey(r)}.json` }, ...(r.slug ? [{ file: `${r.slug}.map.json` }] : [])]) : [];
}

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params, map = file.endsWith(".map.json");
  const r = findRiver(getRiverEntries(), file.replace(/(\.map)?\.json$/, ""));
  const out = r && (map ? riverMap(r) : riverRows(r));
  return out ? Response.json(out) : new Response(null, { status: 404 });
}
