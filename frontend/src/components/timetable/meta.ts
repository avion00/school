/** Small display helpers shared by the timetable components. */
import { formatTime, toMinutes } from "@/lib/attendance";
import type { LessonView, SchoolDay, Slot } from "@/types/timetable";

export { DAY_LONG, DAY_SHORT } from "@/lib/timetable/week";

/** "Mr. Bikash Rai" → "B. Rai" (blocks are narrow). */
export function shortTeacher(name: string | null | undefined): string {
  if (!name) return "No teacher";
  const parts = name.replace(/^(Mr|Ms|Mrs|Dr)\.\s+/, "").split(" ");
  return parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(" ")}` : parts[0];
}

/** "P3" for class slots; the slot name for breaks. */
export function slotShort(slot: Slot, classSlots: Slot[]): string {
  if (slot.type !== "class") return slot.name;
  return `P${classSlots.findIndex((x) => x.id === slot.id) + 1}`;
}

export const slotTime = (slot: Pick<Slot, "start" | "end">) => `${formatTime(slot.start)} – ${formatTime(slot.end)}`;

export const slotMinutes = (slot: Pick<Slot, "start" | "end">) => toMinutes(slot.end) - toMinutes(slot.start);

/** Screen-reader sentence for a lesson. */
export function describeLesson(l: LessonView, where?: string): string {
  const parts = [l.subject.name, l.teacher ? `with ${l.teacher.name}` : "no teacher yet", l.room ? `in ${l.room.name}` : null, where ?? null];
  if (l.adjustment?.type === "substitution") parts.push("substitute today");
  if (l.locked) parts.push("locked");
  if (l.conflict) parts.push(`conflict: ${l.conflict}`);
  return parts.filter(Boolean).join(", ");
}

/** Key of a grid cell. */
export const cellId = (rowId: string, slotId: string) => `${rowId}|${slotId}`;

export const isSchoolDay = (n: number): n is SchoolDay => n >= 0 && n <= 5;
