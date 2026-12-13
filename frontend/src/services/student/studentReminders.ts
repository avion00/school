/**
 * The student's own reminders, checked when the student app opens (mock
 * stand-in for the server's daily job): the exam the day before (with room
 * and seat), the admit card once it is out, events the day before, and
 * homework: what is due today (from 8 AM) and work that is overdue while
 * late submission is still open.
 * Each goes once per school and student.
 */
import { formatDate, formatDateTime, formatTime, formatTimeRange } from "@/lib/format";
import { isoDay, parseIsoDay } from "@/lib/dates";
import { tenantState } from "@/lib/tenancy/tenantStore";
import { currentSubject } from "@/services/accessSession";
import { schoolNow } from "@/services/clock";
import { myHomeworkNow } from "@/services/homeworkService";
import { emitNotification } from "@/services/notify";
import { studentAppService } from "@/services/student/studentApp";
import { studentExamService } from "@/services/student/studentExams";

let sent = new Set<string>();
tenantState("student-reminders", { init: () => new Set<string>(), save: () => sent, load: (s) => (sent = s) });

const tomorrowOf = (today: string) => {
  const d = parseIsoDay(today);
  return isoDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
};

function once(key: string, fn: () => void) {
  if (sent.has(key)) return;
  sent.add(key);
  fn();
}

export async function runStudentReminders(): Promise<void> {
  const me = currentSubject().links?.studentId ?? null;
  if (!me) return;
  const today = isoDay(schoolNow());
  const tomorrow = tomorrowOf(today);
  const to = { studentIds: [me] };

  const plans = await studentExamService.exams().catch(() => []);
  for (const p of plans) {
    if (p.admitCard)
      once(`${me}:admit:${p.exam.id}`, () =>
        emitNotification("admit-card-ready", { id: p.exam.id, auto: "Seat plan published", to, data: { exam: p.exam.name, detail: p.admitCard?.seat ? `${p.admitCard.room} · Seat ${p.admitCard.seat}` : "Open it in the Exams page" } }),
      );
    const day = p.days.find((d) => d.date === tomorrow);
    if (day)
      once(`${me}:exam:${p.exam.id}:${tomorrow}`, () =>
        emitNotification("student-exam-reminder", {
          id: `${p.exam.id}:${tomorrow}`,
          auto: "Exam reminder",
          to,
          data: { exam: `${day.subject} exam`, when: "tomorrow", detail: [formatTimeRange(day.start, day.end), day.seat ? `${day.seat.room} · Seat ${day.seat.seat}` : null, `Report by ${p.reportBy}`].filter(Boolean).join(" · ") },
        }),
      );
  }

  const agenda = await studentAppService.agenda(tomorrow, tomorrow).catch(() => []);
  for (const e of agenda.filter((x) => x.kind === "event"))
    once(`${me}:event:${e.id}:${tomorrow}`, () =>
      emitNotification("student-event-reminder", { id: e.id, auto: "Event reminder", to, data: { title: e.title, when: `${formatDate(tomorrow, { style: "weekdayDay" })}${e.startTime ? `, ${e.startTime}` : ""}`, place: e.location } }),
    );

  homeworkReminders(me, today);
}

/** Due today (once a day, from 8 AM) and overdue-but-still-open (once per homework). */
function homeworkReminders(me: string, today: string) {
  const hw = myHomeworkNow();
  if (!hw) return;
  const to = { studentIds: [me] };
  const now = schoolNow();
  const due = hw.list.filter((x) => x.state === "due-today");
  if (due.length && now.getHours() >= 8)
    once(`${me}:hw-due:${today}`, () =>
      emitNotification("homework-due-today", {
        id: `hw-due-${today}`,
        auto: "Homework reminder",
        to,
        data: { count: due.length, title: due[0].homework.title, detail: due.map((x) => `${x.subject.name} · ${formatTime(x.homework.dueAt)}`).join(", ") },
      }),
    );
  for (const x of hw.list.filter((h) => h.state === "late-open"))
    once(`${me}:hw-overdue:${x.homework.id}`, () =>
      emitNotification("homework-overdue", { id: x.homework.id, auto: "Homework reminder", to, data: { title: x.homework.title, subject: x.subject.name, until: x.homework.lateUntil ? formatDateTime(x.homework.lateUntil) : "" } }),
    );
}
