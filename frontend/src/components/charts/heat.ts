/** Heatmap cell model shared by HeatmapGrid and its callers. */

/** Cell states (attendance today; reusable for any day-status grid). */
export type HeatTone = "present" | "late" | "absent" | "leave" | "holiday" | "none";

export interface HeatCell {
  key: string;
  tone: HeatTone;
  /** Tooltip / screen-reader text: "12 Nov · Present". */
  label: string;
  /** Short value written inside the cell (so colour is not the only signal). */
  text?: string;
}

export const HEAT_LEGEND: { tone: HeatTone; label: string }[] = [
  { tone: "present", label: "Present" },
  { tone: "late", label: "Late" },
  { tone: "absent", label: "Absent" },
  { tone: "leave", label: "Leave" },
  { tone: "holiday", label: "Holiday" },
];

/** "22 present, 1 late, 1 absent" from a row of cells. */
export function heatSummary(cells: HeatCell[]): string {
  const count = (t: HeatTone) => cells.filter((c) => c.tone === t).length;
  return [
    `${count("present")} present`,
    count("late") ? `${count("late")} late` : "",
    count("absent") ? `${count("absent")} absent` : "",
    count("leave") ? `${count("leave")} on leave` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

/* ── Percentage bands (class heatmap, % chips) ────────────────────────── */

/** Bands for a percentage: at or above `good` → good; at or above `watch` → watch; below → low. */
export interface PctThresholds {
  good: number;
  watch: number;
}

export const DEFAULT_PCT_THRESHOLDS: PctThresholds = { good: 95, watch: 90 };

export type PctBand = "good" | "watch" | "low";

export function pctBand(pct: number, t: PctThresholds = DEFAULT_PCT_THRESHOLDS): PctBand {
  return pct >= t.good ? "good" : pct >= t.watch ? "watch" : "low";
}

/** Legend text for the bands: "≥ 95%", "90–94%", "< 90%". */
export function bandLegend(t: PctThresholds = DEFAULT_PCT_THRESHOLDS): { band: PctBand; label: string }[] {
  return [
    { band: "good", label: `≥ ${t.good}%` },
    { band: "watch", label: `${t.watch}–${t.good - 1}%` },
    { band: "low", label: `< ${t.watch}%` },
  ];
}
