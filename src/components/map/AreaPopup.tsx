"use client";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { OfficialMessages } from "@/components/official";
import type { Message } from "@/lib/official";

export function areaPopup(msgs: Message[], at: number): { el: HTMLElement; close: () => void } {
  const el = document.createElement("div");
  el.className = "pop oarea";
  const root = createRoot(el);
  flushSync(() => root.render(<OfficialMessages ms={msgs} at={at} />));    // the map measures the popup as soon as it is placed
  return { el, close: () => { setTimeout(() => root.unmount(), 0); } };
}
