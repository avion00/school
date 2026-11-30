/** Read-rate heatmap by weekday × time band, from delivery history. */
import type { BestTimeHeatmap } from "@/types/communication";

import { minuteOfDay, weekdayOf } from "./time";

export const TIME_BANDS = [
  { label: "6–8 AM", from: 6 * 60, to: 8 * 60 },
  { label: "8–10 AM", from: 8 * 60, to: 10 * 60 },
  { label: "12–2 PM", from: 12 * 60, to: 14 * 60 },
  { label: "4–6 PM", from: 16 * 60, to: 18 * 60 },
  { label: "6–8 PM", from: 18 * 60, to: 20 * 60 },
  { label: "8–10 PM", from: 20 * 60, to: 22 * 60 },
];
export const HEAT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export interface SendSample {
  /** When it was sent. */
  at: string;
  /** Was it read within a day? */
  read: boolean;
}

/** Read rate (%) per weekday (Mon first) × band; cells without data are 0. */
export function bestTimeHeatmap(samples: SendSample[]): BestTimeHeatmap {
  const sent = HEAT_DAYS.map(() => TIME_BANDS.map(() => 0));
  const read = HEAT_DAYS.map(() => TIME_BANDS.map(() => 0));
  for (const s of samples) {
    const m = minuteOfDay(s.at);
    const band = TIME_BANDS.findIndex((b) => m >= b.from && m < b.to);
    if (band < 0) continue;
    const day = (weekdayOf(s.at) + 6) % 7;
    sent[day][band]++;
    if (s.read) read[day][band]++;
  }
  const cells = sent.map((row, d) => row.map((n, b) => (n ? Math.round((read[d][b] / n) * 100) : 0)));
  let best = { day: 0, band: 0 };
  cells.forEach((row, d) => row.forEach((v, b) => {
    if (v > cells[best.day][best.band]) best = { day: d, band: b };
  }));
  return { bands: TIME_BANDS.map((b) => b.label), days: HEAT_DAYS, cells, best: { ...best, label: `${HEAT_DAYS[best.day]} ${TIME_BANDS[best.band].label}` } };
}

/** The band with the highest average read rate on school days (Sun–Fri), e.g. "6–8 PM". */
export function bestBand(map: BestTimeHeatmap): { band: number; label: string; rate: number } {
  const school = [0, 1, 2, 3, 4, 6]; // Mon–Fri + Sun
  let best = { band: 0, rate: -1 };
  map.bands.forEach((_, b) => {
    const rate = Math.round(school.reduce((a, d) => a + map.cells[d][b], 0) / school.length);
    if (rate > best.rate) best = { band: b, rate };
  });
  return { band: best.band, label: map.bands[best.band], rate: best.rate };
}
