"use client";
// The page is static, so only the browser knows how old it is.
import { useSyncExternalStore } from "react";

const subscribe = (tick: () => void) => {
  const id = setInterval(tick, 60_000);
  return () => clearInterval(id);
};
const clientMinute = () => Math.floor(Date.now() / 60_000);
const serverMinute = () => null;

export default function StaleBanner({ observedTo }: { observedTo: string }) {
  const minute = useSyncExternalStore(subscribe, clientMinute, serverMinute);
  if (minute === null) return null;
  const due = new Date(observedTo).getTime() + 0.75 * 3600e3 + 24 * 3600e3;
  const lateH = (minute * 60_000 - due) / 3600e3;
  if (lateH <= 2) return null;
  const days = Math.floor((lateH + 24) / 24);
  return (
    <div className="stale" role="alert">
      This outlook is {days < 2 ? "more than a day" : `${days} days`} old: the daily update appears to have failed. Do not rely on it.
    </div>
  );
}
