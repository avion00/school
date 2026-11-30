/**
 * The writes that work without a connection: they are queued, and the screen
 * shows the new values straight away.
 */
import type { QueryClient } from "@tanstack/react-query";

import { examSnapshot } from "@/services/examService";
import { attendanceSnapshot } from "@/services/attendanceService";
import type { ComposeInput } from "@/services/messagingService";
import { offlineQueue, type MarkPatch } from "@/services/offlineQueue";
import type { AttendanceUpdate, ClassRegister } from "@/types/attendance";

export function queueAttendance(qc: QueryClient, records: AttendanceUpdate[]) {
  const store = attendanceSnapshot.read();
  const base = Object.fromEntries(records.map((r) => [r.studentId, store.days.get(r.date)?.get(r.studentId)?.status ?? null]));
  const first = records[0];
  if (first) {
    const section = store.sectionById.get(first.sectionId)?.label ?? first.sectionId;
    offlineQueue.add(`Attendance for Class ${section}`, records.length, { kind: "attendance", records, base });
    const changed = new Map(records.map((r) => [r.studentId, r.status]));
    qc.setQueriesData<ClassRegister | null>({ queryKey: ["attendance", "day", first.date, "register"] }, (register) =>
      register && {
        ...register,
        entries: register.entries.map((e) => (changed.has(e.student.id) ? { ...e, record: { ...e.record, status: changed.get(e.student.id)!, needsReview: false } } : e)),
      },
    );
  }
  return Promise.resolve({ saved: records.length, queued: true as const });
}

export function queueMark(input: { examId: string; studentId: string; subjectId: string; patch: MarkPatch }) {
  const store = examSnapshot.read();
  const entry = store.marks.find((m) => m.examId === input.examId && m.studentId === input.studentId && m.subjectId === input.subjectId);
  const base = { theory: entry?.theory ?? null, practical: entry?.practical ?? null, absent: entry?.absent ?? false };
  const who = attendanceSnapshot.read().students.get(input.studentId)?.name ?? input.studentId;
  offlineQueue.add(`Mark of ${who}`, 1, { kind: "marks", ...input, base, who });
  return Promise.resolve(undefined);
}

export function queueNotice(input: ComposeInput) {
  offlineQueue.add(`Draft: ${input.title || "message"}`, 1, { kind: "notice", input });
  return Promise.resolve({ messageId: "", noticeId: null, status: "draft" as const, held: false, queued: true as const });
}
