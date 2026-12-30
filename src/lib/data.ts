// Build-time access to the published data.
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

const V1 = path.join(process.cwd(), "public", "data", "v1");

import type { OfficialCheck } from "./accuracy";
import type { MapData, RiverIndex } from "./mapview";
import type { History } from "./unusual";
import type { Latest, Official, Skill, SkillNew, Station, StationDetail } from "./types";

export * from "./types";

function read<T>(rel: string): T {
  return JSON.parse(readFileSync(path.join(V1, rel), "utf8")) as T;
}

export const hasData = () => existsSync(path.join(V1, "latest.json"));
export const getLatest = () => read<Latest>("latest.json");
export const getStations = () => read<{ schema: string; issue: string; stations: Station[] }>("stations.json").stations;
export const getSkill = () => read<Skill>("skill.json");
export const getSkillNew = (): SkillNew | null =>
  existsSync(path.join(V1, "skill_new.json")) ? read<SkillNew>("skill_new.json") : null;
export const getOfficialCheck = (): OfficialCheck | null => {
  const f = path.join(process.cwd(), "public", "official", "accuracy.json");
  return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as OfficialCheck) : null;
};
export const getStation = (id: string): StationDetail | null => {
  const f = path.join(V1, "stations", `${id}.json`);
  return existsSync(f) ? read<StationDetail>(`stations/${id}.json`) : null;
};

export const getMap = (): MapData | null =>
  existsSync(path.join(V1, "map.json")) ? read<MapData>("map.json") : null;

let riversCache: RiverIndex | null | undefined;
export const getRivers = (): RiverIndex | null =>
  (riversCache ??= existsSync(path.join(V1, "rivers_index.json")) ? read<RiverIndex>("rivers_index.json") : null);

let historyCache: Record<string, History> | undefined;
export const getHistory = (id: number): History | null => {
  historyCache ??= (() => { try { return (JSON.parse(readFileSync(path.join(process.cwd(), "data", "history.json"), "utf8")) as { gauges: Record<string, History> }).gauges; } catch { return {}; } })();
  return historyCache[String(id)] ?? null;
};

let officialCache: Record<string, Official> | undefined;
export const getOfficial = (id: number): Official | null => {
  officialCache ??= (() => { try { return JSON.parse(readFileSync(path.join(process.cwd(), "public", "geo", "levels.json"), "utf8")) as Record<string, Official>; } catch { return {}; } })();
  return officialCache[String(id)] ?? null;
};
