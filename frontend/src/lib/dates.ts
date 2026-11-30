/** Local calendar date as YYYY-MM-DD (no timezone shift, unlike toISOString). */
export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Parses YYYY-MM-DD as a *local* date (`new Date("2026-11-23")` would be UTC midnight). */
export function parseIsoDay(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** The 7 dates of the week (Mon–Sun) containing `anchor`. */
export function weekOf(anchor: Date): Date[] {
  const start = new Date(anchor);
  const offset = (start.getDay() + 6) % 7; // Monday = 0
  start.setDate(start.getDate() - offset);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

/** `base` shifted by whole days / hours / minutes. */
export function shift(base: Date, { days = 0, hours = 0, minutes = 0 }: { days?: number; hours?: number; minutes?: number }): Date {
  return new Date(base.getTime() + ((days * 24 + hours) * 60 + minutes) * 60_000);
}

/** Bikram Sambat year of a school date (the year turns in mid-April): "2082". */
export function bsYear(iso: string): number {
  return Number(iso.slice(0, 4)) + (Number(iso.slice(5, 7)) >= 4 ? 57 : 56);
}

/** Weekday keys as the server writes them, Sunday first. */
export const WEEKDAY_KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
