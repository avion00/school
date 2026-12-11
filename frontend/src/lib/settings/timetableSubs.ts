import { BookOpen, Building2, Send, UsersRound, type LucideIcon } from "lucide-react";

export type TimetableSub = "teachers-classes" | "subjects" | "rooms" | "publishing";

/** Settings › Timetable Settings: one page per item in the settings side navigation. */
export const TIMETABLE_SUBS: { id: TimetableSub; label: string; description: string; icon: LucideIcon }[] = [
  { id: "teachers-classes", label: "Teachers & Classes", description: "How much a teacher can take on, and what a class's day can look like.", icon: UsersRound },
  { id: "subjects", label: "Subjects", description: "Core subjects and where lessons go in the day and week.", icon: BookOpen },
  { id: "rooms", label: "Rooms", description: "Rooms and labs, and the subjects that need a special room.", icon: Building2 },
  { id: "publishing", label: "Publishing", description: "Who hears about a new timetable, and how.", icon: Send },
];

export const TIMETABLE_GROUP = "Timetable Settings";
export const isTimetableSub = (v: string | undefined): v is TimetableSub => TIMETABLE_SUBS.some((t) => t.id === v);
