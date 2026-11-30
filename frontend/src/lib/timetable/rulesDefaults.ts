/** Default timetable rules (reference configuration; the Rules page edits a copy). */
import type { GenerationPreferences, TimetableRules } from "@/types/timetable";

export const DEFAULT_TIMETABLE_RULES: TimetableRules = {
  teacher: { maxPerDay: 6, maxPerWeek: 34, maxConsecutive: 3, minFreePerDay: 1, allowOvertime: true },
  subject: {
    coreInMorning: true,
    morningSlots: 4,
    noSameSubjectTwiceADay: true,
    twiceADayExceptions: ["science"],
    sportsNotAfterLunch: true,
    doublePeriodForLabs: true,
    coreSubjects: ["math", "science", "english"],
  },
  rooms: { labSubjects: ["science"], computerSubjects: ["computer"] },
  classes: { maxPerDay: 8, lastPeriodCoreAvoid: true },
  publishing: { notifyTeachers: true, notifyStudents: true, notifyParents: true, channels: ["app", "sms"] },
};

export const DEFAULT_PREFERENCES: GenerationPreferences = {
  coreInMorning: true,
  noSameSubjectInARow: true,
  maxPerTeacherPerDay: 6,
  labsBackToBack: true,
  spreadAcrossWeek: true,
  teacherFreePeriodDaily: true,
  priority: 40,
};
