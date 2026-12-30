"use client";
import { useEffect, useRef, useState } from "react";
import { SITE_URL } from "@/lib/site";

function copyOld(text: string): boolean {
  const had = document.activeElement as HTMLElement | null, t = document.createElement("textarea");
  t.value = text; t.style.cssText = "position:fixed;opacity:0";
  document.body.append(t); t.select();
  try { return document.execCommand("copy"); } catch { return false; } finally { t.remove(); had?.focus({ preventScroll: true }); }
}

export default function ShareButton({ id, title }: { id: number; title: string }) {
  const [said, setSaid] = useState("");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const share = async () => {
    const url = `${SITE_URL}/station/${id}`;
    if (typeof navigator.share === "function") {
      try { await navigator.share({ title, url }); return; }
      catch (e) { if (e instanceof DOMException && e.name === "AbortError") return; }
    }
    let ok = true;
    try { await navigator.clipboard.writeText(url); } catch { ok = copyOld(url); }
    setSaid(ok ? "Link copied" : "Could not copy");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSaid(""), 2500);
  };
  return (
    <span className="share">
      <button type="button" className="sharebtn" aria-label={`Share: ${title}`} title="Share" onClick={share}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="4" cy="9" r="2.3" /><circle cx="13.6" cy="3.9" r="2.3" /><circle cx="13.6" cy="14.1" r="2.3" /><path d="M6 7.9l5.6-2.9M6 10.1l5.6 2.9" />
        </svg>
      </button>
      <span className="said" role="status">{said}</span>
    </span>
  );
}
