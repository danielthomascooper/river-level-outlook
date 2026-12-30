"use client";
import { usePathname } from "next/navigation";
import { OfficialBadge, useOfficial } from "@/components/official";
import { officialName } from "@/lib/official";

export default function OfficialStrip({ children }: { children: React.ReactNode }) {
  const id = Number(usePathname()?.match(/^\/station\/(\d+)/)?.[1]);
  const m = useOfficial()?.by.get(id)?.[0];
  const go = (e: React.MouseEvent) => {
    const box = [...document.querySelectorAll<HTMLElement>(".oblock")].find((x) => x.checkVisibility());
    if (!box) return;
    e.preventDefault();
    box.focus({ preventScroll: true });
    box.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return (
    <div className="wrap ostripwrap">
      <div className={m ? "ounseen" : undefined}>{children}</div>
      {m && <a className="ostripmsg" href="#official" onClick={go}><OfficialBadge sev={m.sev} size={16} /><b>{officialName(m.sev)}</b><span aria-hidden="true">›</span></a>}
    </div>
  );
}
