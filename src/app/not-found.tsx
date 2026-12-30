import type { Metadata } from "next";
import Link from "next/link";
import SiteSearch from "@/components/SiteSearch";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <h1>Page not found</h1>
      <SiteSearch />
      <p className="links"><Link className="btn" href="/">Map</Link><Link className="btn" href="/rivers">Rivers A to Z</Link></p>
    </>
  );
}
