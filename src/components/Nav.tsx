"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const HABRT = [
  "M64.0503 50.69C55.2286 47.7578 49.341 39.2925 49.7333 30.1047C49.9128 25.907 51.3692 21.9002 53.9471 18.5172C56.5231 15.1352 60.0179 12.6434 64.0531 11.3109L65.1496 14.6733C58.332 16.9249 53.5483 23.188 53.2466 30.2574C52.9218 37.8716 57.8176 44.8926 65.1533 47.3313L64.0503 50.691V50.69Z",
  "M21.3453 50.69H13.8467V12.4162H21.1334V15.9546H17.3628V47.1516H21.3453V50.69Z",
  "M40.5238 29.9333C39.0064 29.5125 37.8127 28.8038 36.9753 27.827C35.5948 26.217 35.4967 24.1852 35.3931 22.0333C35.2839 19.7668 35.1608 17.1968 33.375 15.1473C31.6244 13.1378 28.7504 12.2076 24.8216 12.3734V15.9472C27.7132 15.7954 29.7025 16.3215 30.7416 17.5143C31.7086 18.6243 31.7881 20.2846 31.8807 22.2074C31.9963 24.6229 32.1416 27.6287 34.3234 30.1727C34.75 30.6708 35.2302 31.1197 35.7577 31.5219C35.2302 31.9242 34.7509 32.373 34.3234 32.8712C32.1416 35.4151 31.9973 38.421 31.8807 40.8364C31.7881 42.7593 31.7086 44.4195 30.7416 45.5295C29.7025 46.7223 27.7132 47.2484 24.8216 47.0967V50.6705C28.7513 50.8362 31.6253 49.9051 33.375 47.8965C35.1608 45.847 35.2839 43.2779 35.3931 41.0105C35.4967 38.8586 35.5939 36.8268 36.9753 35.2168C37.8127 34.2409 39.0064 33.5323 40.5238 33.1105L41.3362 32.8852V30.1587L40.5238 29.9333Z",
  "M46.7853 46.1562H42.281V50.6891H46.7853V46.1562Z",
];

const LINKS = [
  { href: "/", label: "Map" },
  { href: "/my", label: "My gauges" },
  { href: "/accuracy", label: "Accuracy" },
  { href: "/about", label: "About" },
];

export default function Nav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="menubtn" aria-expanded={open} aria-controls="mainnav" onClick={() => setOpen(!open)}>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 6h16M3 11h16M3 16h16" /></svg>
        <span className="sr">Menu</span>
      </button>
      <nav id="mainnav" aria-label="Main" className={open ? "open" : undefined}>
        {LINKS.map((l) => {
          const on = l.href === "/" ? path === "/" : path.startsWith(l.href);
          return <Link key={l.href} href={l.href} aria-current={on ? "page" : undefined} onClick={() => setOpen(false)}>{l.label}</Link>;
        })}
        <a href="https://www.habrt.com" className="habrt" aria-label="Habrt">
          <svg aria-hidden="true" width="48" height="38" viewBox="0 0 79 62" fill="currentColor">{HABRT.map((d) => <path key={d.slice(0, 12)} d={d} />)}</svg>
        </a>
      </nav>
    </>
  );
}
