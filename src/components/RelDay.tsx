"use client";
// The server has no clock: it renders every day by weekday, and the browser corrects that after hydration.
import { useSyncExternalStore } from "react";
import { dayEnded, dayLabel } from "@/lib/when";

const subscribe = (tick: () => void) => {
  const id = setInterval(tick, 60_000);
  return () => clearInterval(id);
};
const clientNow = () => Math.floor(Date.now() / 60_000) * 60_000;
const onServer = () => null;

export const useNow = () => useSyncExternalStore(subscribe, clientNow, onServer);


export function useLiveLeads<L extends { date: string }>(leads: L[]): L[] {
  const now = useNow();
  return leads.filter((l) => !dayEnded(l.date, now));
}

export function IfLive({ date, children }: { date: string; children: React.ReactNode }) {
  return dayEnded(date, useNow()) ? null : <>{children}</>;
}

export function DayName({ date }: { date: string }) {
  return <>{dayLabel(date, useNow())}</>;
}
