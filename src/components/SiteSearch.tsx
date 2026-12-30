"use client";
import { useRouter } from "next/navigation";
import MapSearch from "@/components/map/MapSearch";
import { riverKey } from "@/lib/riverpages";

export default function SiteSearch() {
  const router = useRouter();
  return (
    <div className="sitesearch">
      <MapSearch data={null} label="" inline onClear={() => {}} onChoose={(c) => {
        // A full load: the map reads its position from the address as it starts, before client-side navigation would have
        // written it.
        if (c.k === "gauge") router.push(`/station/${c.g.id}`);
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load on purpose, see above
        else if (c.k === "river") location.assign(`/?r=${riverKey(c.r)}`);
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- the same
        else if (c.k === "place") location.assign(`/#10/${c.at[1].toFixed(4)}/${c.at[0].toFixed(4)}`);
      }} />
    </div>
  );
}
