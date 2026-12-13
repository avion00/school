/**
 * The notifications the demo starts with, made from what the modules really
 * hold (so Approve and Reject act on real records), plus a few updates for
 * each demo person. Loaded once per school, a module at a time.
 */
import type { NotificationType } from "@/lib/notifications/rules";
import { addMinutes } from "@/lib/notifications/time";
import type { EmitInput } from "@/lib/notifications/types";
import { formatDate, formatDateRange, formatMoney } from "@/lib/format";
import { currentSchoolId, withTenant } from "@/lib/tenancy/context";
import { seedProfile, seedSection } from "@/mocks/schools";
import { accessNow, currentSubject } from "@/services/accessSession";
import { demoStudentIds } from "@/services/student/demoStudents";

export interface SeedEvent {
  type: NotificationType;
  input: EmitInput;
  read?: boolean;
  /** Already decided when the demo starts. */
  done?: { by: string; outcome: string };
}

/** Let the page breathe between the heavier module stores. */
const pause = () => new Promise((resolve) => setTimeout(resolve, 0));

const byUser = (id: string | undefined) => (id ? [id] : []);

export async function seedNotifications(): Promise<SeedEvent[]> {
  const school = currentSchoolId();
  if (withTenant(school, () => seedProfile().empty)) return [];
  const events: SeedEvent[] = [];
  const now = accessNow();
  /** Hours before now. */
  const ago = (hours: number) => addMinutes(now, -Math.round(hours * 60));
  const add = (type: NotificationType, hours: number, input: EmitInput, read = hours > 20) => events.push({ type, read, input: { ...input, at: ago(hours) } });

  const [access, { demoUsers }, { teacherSnapshot }, { attendanceSnapshot }, finance, { examSnapshot }, { db: communication }] = await Promise.all([
    import("@/services/accessStore"),
    import("@/services/accessService"),
    import("@/services/teacherService"),
    import("@/services/attendanceService"),
    import("@/services/financeStore"),
    import("@/services/examService"),
    import("@/services/commStore"),
  ]);

  const people = () => {
    const demo = new Map(demoUsers().map((d) => [d.key, access.db().users.find((u) => u.id === d.userId)]));
    // The signed-in account counts too: a server account isn't one of the demo users.
    const me = currentSubject();
    const signedInAdmin = me.roles.some((r) => r.roleId === "school-admin" || r.roleId === "principal");
    const admins = [...new Set([demo.get("school-admin")?.id, demo.get("principal")?.id, signedInAdmin ? me.id : undefined])].filter((x): x is string => !!x);
    const teacher = demo.get("teacher");
    const classTeacher = demo.get("class-teacher");
    const parent = demo.get("parent");
    const teacherRecords = [teacher, classTeacher].map((u) => u?.linkedRecord.id).filter((x): x is string => !!x);
    const teacherAccounts = [teacher?.id, classTeacher?.id].filter((x): x is string => !!x);
    return { demo, admins, teacher, classTeacher, parent, teacherRecords, teacherAccounts };
  };

  await pause();
  const who = withTenant(school, people);
  const { demo, admins, classTeacher, parent, teacherRecords, teacherAccounts } = who;
  const profile = withTenant(school, () => seedProfile());
  const main = withTenant(school, () => seedSection("c8-A"));
  const mainLabel = `Class ${main.slice(1).replace("-", "")}`;
  const familyName = profile.pinned ? "Adhikari" : profile.surnames[0];
  const personNamed = (design: string, n: number) => (profile.pinned ? design : `${profile.motherNames[n % profile.motherNames.length]} ${profile.surnames[n % profile.surnames.length]}`);
  let today = now.slice(0, 10);
  let teacherName = (_id: string) => "A teacher";

  const staffSection = () => {
    const userOfTeacher = (teacherId: string) => access.db().users.find((u) => u.linkedRecord.type === "teacher" && u.linkedRecord.id === teacherId);
    const teachers = teacherSnapshot.read();
    const names = new Map(teachers.teachers.map((t) => [t.id, t.fullName]));
    teacherName = (id) => names.get(id) ?? "A teacher";
    teachers.leaves
      .filter((l) => l.status === "pending")
      .slice(0, 3)
      .forEach((l, i) => {
        const account = userOfTeacher(l.teacherId);
        add("teacher-leave-requested", 1 + i * 22, { id: l.id, actor: account ? { id: account.id, name: account.name } : null, data: { person: teacherName(l.teacherId), dates: formatDateRange(l.from, l.to), reason: l.reason } }, false);
      });
  };

  const attendanceSection = () => {
    const attendance = attendanceSnapshot.read();
    attendance.leaves
      .filter((l) => l.status === "pending")
      .sort((a, b) => Number(b.sectionId === main) - Number(a.sectionId === main))
      .slice(0, 4)
      .forEach((l, i) => add("student-leave-requested", 2 + i * 9, { id: l.id, actor: null, to: { sectionIds: [l.sectionId], studentIds: [l.student.id] }, data: { person: l.student.name, className: `Class ${l.classLabel}`, dates: formatDateRange(l.from, l.to), reason: l.reason } }, false));
    today = attendance.today;
    const roster = attendance.rosters[main] ?? [];
    const [classId, section] = main.split("-");
    roster.slice(2, 5).forEach((student, i) => add("student-absent", 0.6 - i * 0.05, { id: `${student.id}:${today}`, member: student.id, auto: "Absent after the cut-off", to: { sectionIds: [main], studentIds: [student.id] }, data: { person: student.name, className: mainLabel, classId, section, sectionId: main, date: formatDate(today) } }, false));
    if (roster[6]) add("student-at-risk", 27, { id: roster[6].id, auto: "Attendance below the limit", to: { sectionIds: [main] }, data: { person: roster[6].name, className: mainLabel, reason: "Attendance below 75%", date: formatDate(today) } });
  };

  const financeSection = () => {
    const money = finance.db();
    const REQUEST: Partial<Record<string, NotificationType>> = { refund: "refund-requested", void: "void-requested", discount: "discount-requested", waiver: "discount-requested", expense: "expense-requested" };
    money.approvals
      .filter((a) => a.status === "pending")
      .slice(0, 6)
      .forEach((a, i) => {
        const type = REQUEST[a.kind];
        if (!type) return;
        const receipt = money.receipts.find((r) => r.id === a.targetId);
        add(type, 3 + i * 7, { id: a.id, actor: { id: a.requestedBy.id, name: a.requestedBy.name }, data: { person: receipt?.studentName ?? a.detail, number: receipt?.number ?? "", amount: formatMoney(a.amount), reason: a.reason, what: a.title } }, false);
      });
    [...money.receipts]
      .sort((a, b) => b.paidAt.localeCompare(a.paidAt))
      .slice(0, 3)
      .reverse()
      .forEach((r, i) => add("payment-received", 1.5 - i * 0.2, { id: r.id, member: r.id, auto: "Online payment confirmed", data: { amount: formatMoney(r.amount), person: r.studentName, number: r.number, method: r.method, date: today } }));
    add("reconciliation-review", 5, { id: "reconciliation", auto: "Bank statement imported", data: { count: 4, detail: "4 deposits could not be matched on their own" } });
    add("cash-closing", 20, { id: `closing:${today}`, auto: "End of the counter day", data: { amount: formatMoney(4200000) } });
    add("payment-failed", 4, { id: "failed-1", auto: "Gateway response", to: { studentIds: parent?.childIds.slice(0, 1) ?? [] }, data: { amount: formatMoney(350000), person: "Online payment", method: "Khalti", reason: "The wallet declined it" } });
    const child = parent?.childIds[0];
    if (child) {
      const name = access.studentRecord(child)?.name ?? "Your child";
      add("fee-due", 26, { id: `due:${child}`, auto: "Fee reminder", to: { studentIds: [child] }, data: { amount: formatMoney(290000), due: formatDate("2025-12-05"), person: name } }, false);
      add("fee-overdue", 50, { id: `overdue:${child}`, auto: "Overdue reminder", to: { studentIds: [child] }, data: { amount: formatMoney(120000), due: formatDate("2025-11-10"), person: name } });
      add("message-received", 3, { id: "msg-parent", to: { userIds: byUser(parent?.id) }, actor: null, data: { person: classTeacher?.name ?? "Class teacher", preview: "Please send the signed form tomorrow." } }, false);
    }
  };

  const examSection = () => {
    const child = parent?.childIds[0];
    const exams = examSnapshot.read();
    const examName = (id: string) => exams.exams.find((e) => e.id === id)?.name ?? "Exam";
    exams.papers
      .filter((p) => p.status === "submitted")
      .slice(0, 2)
      .forEach((p, i) => add("paper-submitted", 6 + i * 20, { id: p.id, actor: null, data: { subject: p.subjectId.replace(/(^|-)([a-z])/g, (_, gap: string, letter: string) => `${gap ? " " : ""}${letter.toUpperCase()}`), className: p.classId.replace("c", "Class "), exam: examName(p.examId), examId: p.examId, person: p.setterId ? teacherName(p.setterId) : "" } }, false));
    const current = exams.exams.find((e) => e.status !== "archived" && e.status !== "results-published") ?? exams.exams[0];
    if (current && teacherRecords.length) {
      add("marks-deadline", 8, { id: `${current.id}:${main}`, auto: "Marks deadline in 3 days", to: { teacherIds: teacherRecords }, data: { due: formatDate("2025-11-29"), exam: current.name, className: mainLabel, subject: "Mathematics" } }, false);
      add("marks-returned", 30, { id: `${current.id}:${seedSection("c8-B")}:returned`, actor: null, to: { teacherIds: teacherRecords }, data: { exam: current.name, className: `Class ${seedSection("c8-B").slice(1).replace("-", "")}`, subject: "Mathematics", note: "Two totals don't add up" } });
    }
    const published = exams.exams.find((e) => e.status === "results-published");
    if (published) add("results-published", 96, { id: published.id, auto: "Scheduled publish", to: { studentIds: child ? [child] : [] }, data: { exam: published.name, summary: "Report cards are ready" } });
  };

  const generalSection = () => {
    const comm = communication();
    const notice = comm.notices.filter((n) => n.status === "published").sort((a, b) => b.publishAt.localeCompare(a.publishAt))[0];
    if (notice) add("notice-published", 7, { id: notice.id, actor: null, to: { userIds: [...teacherAccounts, ...byUser(parent?.id), ...admins] }, data: { title: notice.title, audience: notice.audience.label } }, false);
    const event = comm.events.find((e) => e.start >= today);
    if (event) add("event-reminder", 28, { id: event.id, auto: "Reminder before an event", to: { userIds: [...teacherAccounts, ...byUser(parent?.id), ...admins] }, data: { title: event.title, when: formatDate(event.start), place: event.location } });
    const child = parent?.childIds[0];
    const childFirst = profile.pinned ? "Aarav" : (child ? access.studentRecord(child)?.name.split(" ")[0] : null) ?? "a student";
    add("message-received", 0.3, { id: "msg-admin", actor: null, to: { userIds: admins }, data: { person: `${personNamed("Sunita Karki", 1)} (parent)`, preview: "Can we meet about transport fees?" } }, false);
    add("message-received", 22, { id: "msg-teacher", actor: null, to: { userIds: teacherAccounts }, data: { person: `Parent of ${childFirst}`, preview: `${childFirst} will be late on Friday.` } }, false);

    if (teacherRecords.length) {
      add("substitution-assigned", 1.2, { id: "sub-demo", auto: "Cover for approved leave", to: { teacherIds: teacherRecords }, data: { className: "Class 7B", when: `${formatDate(today)}, Period 4`, subject: "Science", for: personNamed(`Ramesh ${familyName}`, 2) } }, false);
      add("timetable-published", 120, { id: "tt-2", actor: null, to: { teacherIds: teacherRecords }, data: { version: 2, from: formatDate("2025-11-02"), note: "Winter bell times" } });
    }
    add("backup-completed", 8.5, { id: "backup-auto", auto: "Daily automatic backup", data: { detail: "All modules · saved off-site" } });
    add("report-ready", 3.5, { id: "report-demo", auto: "Scheduled report", to: { userIds: admins }, data: { title: "Daily Attendance Summary", detail: "Sent to your reports" } }, false);
    add("report-failed", 49, { id: "report-failed-demo", auto: "Scheduled report", to: { userIds: byUser(demo.get("accountant")?.id) }, data: { title: "Weekly Dues", reason: "No recipients had an email address" } });
    add("new-device", 44, { id: profile.principal.id, auto: "Sign-in from a new device", to: { userIds: admins }, data: { device: "Chrome on Android", place: "Pokhara" } }, true);
    add("permission-changed", 200, { id: "perm-demo", actor: null, to: { userIds: byUser(classTeacher?.id) }, data: { change: "Class Teacher role added", by: "Principal" } });
    add("integration-failing", 2.5, { id: "connectips", auto: "Connection check", data: { name: "ConnectIPS", reason: "The gateway timed out twice" } }, false);
    // Decisions already taken this week.
    const decided = { by: demo.get("principal")?.name ?? "Principal", outcome: "Approved" };
    [
      { hours: 52, person: personNamed("Binod Adhikari", 3), dates: formatDate("2025-11-24") },
      { hours: 75, person: personNamed("Maya Shrestha", 4), dates: formatDate("2025-11-21") },
    ].forEach((d, i) => events.push({ type: "teacher-leave-requested", read: true, done: decided, input: { id: `leave-done-${i}`, at: ago(d.hours), actor: null, data: { person: d.person, dates: d.dates, reason: "Family function" } } }));
  };

  /** What each demo student finds in their bell (student app). */
  const studentSection = () => {
    const ids = Object.values(demoStudentIds((id) => access.db().users.some((u) => u.type === "student" && u.status === "active" && u.linkedRecord.id === id)));
    if (!ids.length) return;
    const to = { studentIds: ids };
    add("student-timetable-change", 0.8, { id: `stu-sub:${today}`, member: "sub", auto: "Teacher on leave", to, data: { title: "A substitute teacher today", when: `${formatDate(today)}, Period 3`, detail: "Your usual teacher is away" } }, false);
    add("student-notice", 3, { id: "stu-notice-winter", actor: null, to, data: { title: "Winter uniform from Sunday", from: "Principal's office" } }, false);
    add("student-exam-reminder", 6, { id: "stu-exam-remind", auto: "Exam routine published", to, data: { exam: "Second Terminal Exam", when: "in two weeks", detail: "Check the routine and start revising" } }, false);
    add("student-event-reminder", 26, { id: "stu-event-remind", auto: "Event reminder", to, data: { title: "Inter-house quiz", when: "Friday, 11:00 AM", place: "Main hall" } });
    add("homework-checked", 30, { id: "stu-hw-checked", actor: null, to, data: { subject: "Science", title: "Plant cell diagram", feedback: "Well labelled!" } });
  };

  for (const section of [staffSection, attendanceSection, financeSection, examSection, generalSection, studentSection]) {
    await pause();
    withTenant(school, section);
  }

  // Delivered oldest first, as they happened.
  return events.sort((a, b) => a.input.at!.localeCompare(b.input.at!));
}
