/** Times are local ISO strings ("2025-11-26T10:30:00"), as the whole demo uses. */
import type { Quiet } from "./types";

const two = (n: number) => String(n).padStart(2, "0");
const parse = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
export const toIso = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;

export function addMinutes(iso: string, minutes: number): string {
  const d = parse(iso);
  d.setMinutes(d.getMinutes() + minutes);
  return toIso(d);
}

export const addDays = (iso: string, days: number) => addMinutes(iso, days * 24 * 60);
export const minutesBetween = (from: string, to: string) => Math.floor((parse(to).getTime() - parse(from).getTime()) / 60_000);
export const dayOf = (iso: string) => iso.slice(0, 10);

/** Quiet hours may run over midnight ("21:00" → "07:00"). */
export function inQuietHours(now: string, quiet: Quiet): boolean {
  const t = now.slice(11, 16);
  if (quiet.from === quiet.to) return false;
  return quiet.from < quiet.to ? t >= quiet.from && t < quiet.to : t >= quiet.from || t < quiet.to;
}

/** The next time the clock shows `time` ("18:00"), today or tomorrow. */
export function nextAt(now: string, time: string): string {
  const today = `${dayOf(now)}T${time}:00`;
  return today > now ? today : `${dayOf(addDays(now, 1))}T${time}:00`;
}
