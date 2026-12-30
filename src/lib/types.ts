export type ThresholdKey = "q90" | "q95" | "q99";
export const THRESHOLDS: ThresholdKey[] = ["q90", "q95", "q99"];
export type NowStatus = "normal" | "raised" | "high" | "very_high";

export interface Latest {
  schema: string;
  issue: string;
  observed_to: string;
  generated_at: string;
  engine: "lstm" | "tree";
  n_forecast: number;
  n_held: number;
  n_new_forecast?: number;
  n_new_held?: number;
  lead_days: { lead: number; date: string; window: string }[];
  thresholds: { key: ThresholdKey; label: string; days_per_year: number; meaning: string }[];
  disclaimer: string;
  attribution: string[];
}

export interface Accuracy {
  grade: "good" | "fair" | "limited";
  chances: boolean;
  tested: string;
  err_cm: (number | null)[];
  naive_err_cm: (number | null)[];
  kind?: string | null;
  rescaled_year?: number | null;
}

export interface Station {
  id: number;
  name: string | null;
  river: string | null;
  ea_name?: string | null;
  ea_river?: string | null;
  region?: string | null;
  ea_live_url?: string | null;
  now_status?: NowStatus | null;
  held_public?: string | null;
  held_since?: string | null;
  lat: number | null;
  lon: number | null;
  thresholds_m: Record<ThresholdKey, number | null> | null;
  record_m: number | null;
  record_date: string | null;
  status: "forecast" | "held";
  held_reason: string | null;
  level_now_m?: number | null;
  change_m?: number | null;
  max_p?: Record<string, number | null>;
  tier?: "new";
  engine?: "level_only";
  accuracy?: Accuracy;
  source?: "ea" | "nrw";
  ea_ref?: string;
  recent_days_per_year?: Record<ThresholdKey, number>;
  levels_from?: number;
  provisional?: boolean;
  gov_offset_m?: number | null;    // m: GOV.UK value minus ours
  nearby?: { id: number; title: string; km: number; same_river: boolean }[];
}

export interface LeadForecast {
  lead: number;
  date: string;
  p: Record<ThresholdKey, number | null>;
  usable: Record<ThresholdKey, boolean>;
  quantiles_m: Record<"q05" | "q25" | "q50" | "q75" | "q95" | "q99", number | null>;
  envelope_m: number | null;
}

export interface StationForecast {
  level_now_m: number | null;
  leads: LeadForecast[];
}

export interface TrackRecord {
  n: number;
  since?: string;
  median_abs_error_m: number | null;
  raised_days: number;
  in90_n?: number;
  in90_k?: number;
  in90_raised_n?: number;
  in90_raised_k?: number;
  within_q99: number | null;
}

export interface StationDetail {
  schema: string;
  issue: string;
  station: Station;
  forecast: StationForecast | null;
  observed: { date: string; level_max_m: number | null }[];
  track_record: TrackRecord | null;
}

export interface RiseRate {
  hit_rate: number | null; hit_lo?: number | null; hit_hi?: number | null;
  false_alarm_ratio: number | null; far_lo?: number | null; far_hi?: number | null;
}
export interface RiseCell { events: number; band30: RiseRate; band50: RiseRate }

export interface SkillCell {
  lead: number;
  threshold: ThresholdKey;
  label: string;
  usable: boolean;
  band30: { hit_rate: number | null; false_alarm_ratio: number | null };
  band50: { hit_rate: number | null; false_alarm_ratio: number | null };
  rise?: RiseCell;
}

export interface HourlyCut { ahead6: RiseRate; ahead12: RiseRate; false_alarm_ratio: number | null }
export interface HourlyLevel { crossings: number; cut30: HourlyCut; cut50: HourlyCut }
export interface SkillHourly {
  period: string;
  raised?: HourlyLevel;
  high?: HourlyLevel;
  said?: Partial<Record<"by" | "within" | "likely" | "possible", { came_true: number | null; statements: number }>>;
}

export interface Skill {
  schema: string;
  engine: string;
  period: string;
  station_days?: number | null;
  stations?: number | null;
  cells: SkillCell[];
  hourly?: SkillHourly;
}

export interface SkillWelsh {
  stations: number; grades: Record<string, number>; no_chances: number; period: string; record_from: number;
  cells: { lead: number; threshold: ThresholdKey; usable: boolean; band30: { hit_rate: number | null; false_alarm_ratio: number | null }; band50: { hit_rate: number | null; false_alarm_ratio: number | null }; rise?: RiseCell }[];
}
export interface SkillNew extends Skill {
  welsh?: SkillWelsh | null;
  grades: Record<string, number>;
  no_chances: number;
}

// m: a flood alerts possible, w property flooding possible, n top of the normal range
export interface Official { a?: number; w?: number; n?: number }

export const labelsOf = (latest: Latest) =>
  Object.fromEntries(latest.thresholds.map((t) => [t.key, t.label])) as Record<ThresholdKey, string>;
