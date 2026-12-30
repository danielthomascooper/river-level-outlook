"use client";
import { useSyncExternalStore } from "react";
import { emptyMine, load, subscribe, type Mine } from "@/lib/mine";

export function useMine(): Mine {
  return useSyncExternalStore(subscribe, load, emptyMine);
}
