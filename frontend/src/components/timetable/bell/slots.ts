/** Bell schedule rows: types, colours, default names and period numbering. */
import { BookOpen, Coffee, Megaphone, Sunrise, Utensils, type LucideIcon } from "lucide-react";

import type { Slot, SlotType } from "@/types/timetable";

export const SLOT_TYPES: { value: SlotType; label: string }[] = [
  { value: "class", label: "Class" },
  { value: "break", label: "Break" },
  { value: "lunch", label: "Lunch" },
  { value: "assembly", label: "Assembly" },
  { value: "zero", label: "Zero period" },
];
export const SLOT_DOT: Record<SlotType, string> = { class: "bg-primary", break: "bg-accent-orange", lunch: "bg-warning", assembly: "bg-info", zero: "bg-accent-violet" };
export const DEFAULT_NAME: Record<SlotType, string> = { class: "Period", break: "Short Break", lunch: "Lunch", assembly: "Assembly", zero: "Zero Period" };


/** Class periods keep stable ids (p1…) so lessons stay put; "Period n" names follow their order. */
export function renumber(slots: Slot[]): Slot[] {
  let n = 0;
  return slots.map((s, i) => {
    if (s.type !== "class") return { ...s, order: i + 1 };
    n++;
    const auto = /^Period \d+$/.test(s.name) || s.name === DEFAULT_NAME.class;
    return { ...s, order: i + 1, name: auto ? `Period ${n}` : s.name };
  });
}

export function nextClassId(slots: Slot[]): string {
  const used = new Set(slots.map((s) => s.id));
  let i = 1;
  while (used.has(`p${i}`)) i++;
  return `p${i}`;
}

export const SLOT_ICON: Record<SlotType, LucideIcon> = { class: BookOpen, break: Coffee, lunch: Utensils, assembly: Megaphone, zero: Sunrise };
export const SLOT_TILE: Record<SlotType, string> = {
  class: "bg-primary-soft text-primary",
  break: "bg-accent-orange-soft text-accent-orange",
  lunch: "bg-warning-soft text-warning",
  assembly: "bg-info-soft text-info",
  zero: "bg-accent-violet-soft text-accent-violet",
};
