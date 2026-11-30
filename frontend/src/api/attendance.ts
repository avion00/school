/**
 * Attendance (backend): the daily register and monthly sheets the teacher
 * portal uses, and staff registers. The admin Attendance module runs on
 * services/attendanceService.ts.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { get, getAll, post, type Schemas } from "./http";
import type {
  AttendanceStatus, Holiday, MonthlyAttendance, StudentRef,
  TeacherMonthlyAttendance, TeacherRef,
} from "./types/attendance";

export const toStatus = (s: string | null | undefined): AttendanceStatus | undefined =>
  s ? ((s === "half_day" ? "half-day" : s) as AttendanceStatus) : undefined;
export const fromStatus = (s: AttendanceStatus): string => (s === "half-day" ? "half_day" : s);

const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** Not a weekend (per school settings) and not inside a holiday. */
export function isWorkingDay(year: number, month: number, day: number, holidays: Holiday[], weekendDays: string[]): boolean {
  const d = new Date(year, month - 1, day);
  if (weekendDays.includes(DAY_NAMES[d.getDay()])) return false;
  const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return !holidays.some((h) => h.date === iso);
}

export function useWeekendDays() {
  return useQuery({
    queryKey: ["settings", "attendance"],
    queryFn: () => get<{ weekend_days: string[] }>("/settings/attendance/"),
    staleTime: 10 * 60_000,
    select: (d) => d.weekend_days,
  });
}

// ── daily register ───────────────────────────────────────────────────────────

export interface RegisterRow { student: StudentRef; status: AttendanceStatus | undefined; remark: string }

export function useRegister(sectionId: string | undefined, date: string) {
  return useQuery({
    queryKey: ["attendance", "register", sectionId, date],
    queryFn: async () => {
      const r = await get<{
        date: string; holiday: string | null; marked: number;
        students: { student: string; name: string; roll_number: string; admission_number: string; status: string | null; remark: string }[];
      }>("/attendance/register/", { section: sectionId, date });
      return {
        holiday: r.holiday,
        marked: r.marked,
        rows: r.students.map((s): RegisterRow => ({
          student: { id: s.student, name: s.name, rollNo: s.roll_number || s.admission_number, className: "", section: "" },
          status: toStatus(s.status), remark: s.remark,
        })),
      };
    },
    enabled: !!sectionId,
  });
}

export function useSaveRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { date: string; records: { student: string; status: AttendanceStatus; remark?: string }[] }) =>
      post<{ results: unknown[] }>("/attendance/bulk/", {
        date: v.date, records: v.records.map((r) => ({ ...r, status: fromStatus(r.status) })),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["attendance"] }),
  });
}

// ── monthly sheet ────────────────────────────────────────────────────────────

export function useMonthlySheet(sectionId: string | undefined, year: number, month: number) {
  return useQuery({
    queryKey: ["attendance", "monthly", sectionId, year, month],
    queryFn: async () => {
      const r = await get<{
        days: number; holidays: { name: string; start_date: string; end_date: string }[];
        rows: { student: string; name: string; roll_number: string; records: Record<string, string | null> }[];
      }>("/attendance/monthly/", { section: sectionId, year, month });
      const holidays: Holiday[] = [];
      for (const h of r.holidays) {
        for (let d = new Date(h.start_date); d <= new Date(h.end_date); d.setDate(d.getDate() + 1)) {
          holidays.push({ date: d.toISOString().slice(0, 10), name: h.name });
        }
      }
      const students: StudentRef[] = r.rows.map((x) => ({ id: x.student, name: x.name, rollNo: x.roll_number, className: "", section: "" }));
      const attendance: MonthlyAttendance[] = r.rows.map((x) => ({
        studentId: x.student, year, month,
        records: Object.fromEntries(Object.entries(x.records).filter(([, v]) => v).map(([d, v]) => [Number(d), toStatus(v)!])),
      }));
      return { students, attendance, holidays, days: r.days };
    },
    enabled: !!sectionId,
  });
}

// ── staff ────────────────────────────────────────────────────────────────────

export function useStaffMonthly(year: number, month: number) {
  return useQuery({
    queryKey: ["attendance", "staff", year, month],
    queryFn: async () => {
      const [sheet, teachers] = await Promise.all([
        get<{ days: number; rows: { teacher: string; name: string; employee_id: string; records: Record<string, string | null> }[] }>(
          "/staff-attendance/monthly/", { year, month }),
        getAll<Schemas["Teacher"]>("/teachers/"),
      ]);
      const byId = new Map(teachers.map((t) => [t.id, t]));
      const refs: TeacherRef[] = sheet.rows.map((r) => ({
        id: r.teacher, name: r.name, employeeId: r.employee_id,
        subject: byId.get(r.teacher)?.primary_subject_name ?? byId.get(r.teacher)?.subjects[0] ?? "",
        designation: byId.get(r.teacher)?.designation ?? "",
      }));
      const attendance: TeacherMonthlyAttendance[] = sheet.rows.map((r) => ({
        teacherId: r.teacher, year, month,
        records: Object.fromEntries(Object.entries(r.records).filter(([, v]) => v).map(([d, v]) => [Number(d), toStatus(v)!])),
      }));
      return { teachers: refs, attendance, days: sheet.days };
    },
  });
}

export function useSaveStaffRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { date: string; records: { teacher: string; status: AttendanceStatus }[] }) =>
      post("/staff-attendance/bulk/", { date: v.date, records: v.records.map((r) => ({ ...r, status: fromStatus(r.status) })) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["attendance", "staff"] }),
  });
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
