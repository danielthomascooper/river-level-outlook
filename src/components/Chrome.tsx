"use client";
import { usePathname } from "next/navigation";

const onMap = (path: string | null) => path === "/";

export function OffMap({ children }: { children: React.ReactNode }) {
  return onMap(usePathname()) ? null : <>{children}</>;
}

export function OnGauge({ children }: { children: React.ReactNode }) {
  return /^\/(station|river)\//.test(usePathname() ?? "") ? <>{children}</> : null;
}

export function Main({ children }: { children: React.ReactNode }) {
  return <main id="main" className={onMap(usePathname()) ? "onmap" : "wrap"} tabIndex={-1}>{children}</main>;
}
