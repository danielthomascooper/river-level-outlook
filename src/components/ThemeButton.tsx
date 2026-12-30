"use client";
import { useSyncExternalStore } from "react";
import { onTheme, setTheme, storedTheme, type Theme } from "@/lib/theme";

const NEXT: Record<Theme, Theme> = { system: "light", light: "dark", dark: "system" };
const NAME: Record<Theme, string> = { system: "system", light: "light", dark: "dark" };

export default function ThemeButton() {
  const t = useSyncExternalStore(onTheme, storedTheme, () => "system" as Theme);
  return (
    <button type="button" className="themebtn" onClick={() => setTheme(NEXT[t])}
            aria-label={`Theme: ${NAME[t]}. Switch to ${NAME[NEXT[t]]}`} title={`Theme: ${NAME[t]}`}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        {t === "light" ? (
          <><circle cx="10" cy="10" r="3.6" /><path d="M10 1.8v2.2M10 16v2.2M1.8 10h2.2M16 10h2.2M4.2 4.2l1.6 1.6M14.2 14.2l1.6 1.6M4.2 15.8l1.6-1.6M14.2 5.8l1.6-1.6" /></>
        ) : t === "dark" ? (
          <path d="M16.2 12.4A6.8 6.8 0 0 1 7.6 3.8a6.8 6.8 0 1 0 8.6 8.6Z" fill="currentColor" stroke="none" />
        ) : (
          <><circle cx="10" cy="10" r="7" /><path d="M10 3a7 7 0 0 1 0 14Z" fill="currentColor" stroke="none" /></>
        )}
      </svg>
    </button>
  );
}
