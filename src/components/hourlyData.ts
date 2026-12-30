"use client";
import { checkGauge, needsFile, type HourlyGauge, type HourlySummary } from "@/lib/hourly";

const get = (u: string): Promise<unknown> => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);

let summaryP: Promise<HourlySummary | null> | null = null;
export const loadHourlySummary = () =>
  (summaryP ??= get("/data/v1/hourly/latest.json").then((s) => (s && typeof s === "object" && "g" in s ? withFiles(s as HourlySummary) : null)));

const FILES_MS = 2000;
async function withFiles(s: HourlySummary): Promise<HourlySummary> {
  const ids = Array.isArray(s.g) ? needsFile(s) : [];
  if (!ids.length) return s;
  const files = new Map<number, HourlyGauge>();
  const all = Promise.all(ids.map((id) => loadHourlyGauge(id).then((f) => { if (f) files.set(id, f); })));
  await Promise.race([all, new Promise((ok) => setTimeout(ok, FILES_MS))]);
  return { ...s, files: new Map(files) };
}

const gauges = new Map<number, Promise<HourlyGauge | null>>();
export const loadHourlyGauge = (id: number): Promise<HourlyGauge | null> => {
  let p = gauges.get(id);
  if (!p) { p = get(`/data/v1/hourly/g/${id}.json`).then(checkGauge); gauges.set(id, p); }
  return p;
};
