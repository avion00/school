/**
 * AI service: insights, CV extraction, summaries, recommendations, chat and
 * the list's "smart filter".
 *
 * This is a MOCK with canned, data-aware answers and a realistic delay. The
 * `AiService` interface is what the UI depends on: to connect a real AI API,
 * replace `mockAi` below (or this whole file) with an implementation of the
 * same interface. Nothing else changes.
 */
import { samplePeople } from "@/services/platform/sample";
import { sectionLimit } from "@/services/accessSession";
import { DEPARTMENTS, DEPARTMENT_SUBJECTS, departmentName } from "@/lib/teachers";
import { formatTime, fromMinutes, toMinutes } from "@/lib/attendance";
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { getAttendanceFacts } from "@/services/attendanceService";
import { getFinanceAiFacts } from "@/services/financeStore";
import { mockRequest, QUICK_DELAY } from "@/services/source";
import { getAutomationFacts } from "@/services/teacherService";
import { draftRemarkText, getExamAiFacts } from "@/services/examService";
import { getTimetableAiFacts, type TimetableAiFacts } from "@/services/timetableService";
import { cellKey } from "@/lib/scheduler/context";
import { DAY_LONG } from "@/lib/timetable/week";
import type { EventConflict, RewriteMode, SurveySummary, UrgencyCheck } from "@/types/ai";
import type { MeetingBrief, MeetingChildFacts, MeetingSummary } from "@/types/meetings";
import { formatMoney } from "@/lib/format";
import type { StudentResult } from "@/types/exam";
import type {
  BellAdjustProposal,
  CellRef,
  Conflict,
  ConflictExplanation,
  Lesson,
  RulesCheckItem,
  RulesFeasibility,
  SchoolDay,
  TimetableRules,
  TimetableSuggestionScope,
} from "@/types/timetable";
import type { LeaveCheck, ReportConfig, ReportFormat, ReportType, RulesRecommendation, StudentLeaveRequest } from "@/types/attendance";
import type {
  AIChatMessage,
  AIContext,
  AIInsight,
  CvExtraction,
  DepartmentId,
  EmploymentType,
  TeacherInput,
  TeacherListQuery,
  TeacherTab,
  Term,
} from "@/types/teacher";
import { schoolName, senderName } from "@/services/branding";
import { assertAI } from "@/services/aiAvailability";
import type { AiFeatureId } from "@/lib/settings/platform/ops";

export interface SmartFilterResult {
  /** Filters to apply on the list (only the keys that matched). */
  query: Partial<TeacherListQuery>;
  /** Human summary: "Free teachers in period 3". Empty when nothing matched. */
  summary: string;
}

export interface SuggestedAssignment {
  text: string;
  sectionIds: string[];
  periods: number;
}

export interface ReportQueryResult {
  /** Builder fields the text mentioned (only those keys). */
  config: Partial<ReportConfig>;
  /** "Defaulters below 80% · Class 9 · this term". Empty when nothing matched. */
  summary: string;
}

export interface AiService {
  getInsights(context: AIContext): Promise<AIInsight[]>;
  extractFromCV(file: File): Promise<CvExtraction>;
  getTeacherSummary(teacherId: string): Promise<AIInsight[]>;
  getRecommendations(term: Term): Promise<AIInsight[]>;
  suggestAssignment(input: { department: DepartmentId; firstName: string }): Promise<SuggestedAssignment | null>;
  parseSmartFilter(text: string): Promise<SmartFilterResult>;
  chat(messages: AIChatMessage[]): Promise<AIChatMessage>;
  // Attendance
  getAttendanceInsights(date: string): Promise<AIInsight[]>;
  getFollowUpSuggestions(): Promise<AIInsight[]>;
  checkLeaveRequest(request: StudentLeaveRequest): Promise<LeaveCheck>;
  parseReportQuery(text: string): Promise<ReportQueryResult>;
  getRulesRecommendation(): Promise<RulesRecommendation | null>;
  /** One suggestion for a class register ("... was late 4 times this week"). */
  getRegisterSuggestion(sectionId: string): Promise<AIInsight | null>;
  // Timetable
  /** Fix / move / assign suggestions for the hub, a class or a teacher. */
  getTimetableSuggestions(scope: TimetableSuggestionScope): Promise<AIInsight[]>;
  explainConflict(conflict: Conflict): Promise<ConflictExplanation>;
  /** A preview of a more even bell schedule (nothing is saved), or null when it is already even. */
  smartAdjustBellSchedule(scheduleId: string): Promise<BellAdjustProposal | null>;
  checkRulesFeasibility(rules: TimetableRules): Promise<RulesFeasibility | null>;
  // Exams
  /** Hub summary: papers due, biggest result drop, rooms without invigilators. */
  getExamSummary(sessionId?: string): Promise<AIInsight[]>;
  /** Paper Review findings (out of syllabus, similar to past papers, difficulty). */
  reviewPaper(paperId: string): Promise<AIInsight[]>;
  explainMarksFlags(examId: string): Promise<AIInsight | null>;
  suggestClassTestTopic(topic: string, recentTopics: string[]): Promise<string | null>;
  /** A short, personal report card remark (editable). */
  draftRemark(result: StudentResult, studentName: string): Promise<string>;
  checkGrading(problems: string[]): Promise<AIInsight>;
  // Fees & Finance
  /** Read-only observations about collections and spending; they change nothing. */
  getFinanceInsights(): Promise<AIInsight[]>;

  // Communication (canned mocks; output is always a suggestion the admin reviews)
  draftNotice(idea: string): Promise<{ title: string; body: string }>;
  rewrite(text: string, mode: RewriteMode): Promise<string>;
  toSms(text: string): Promise<string>;
  translate(text: string, to: "en" | "ne"): Promise<string>;
  summarizeMessage(text: string): Promise<string>;
  suggestReply(conversation: { parentName: string; studentName: string; lastMessage: string; tags: string[] }): Promise<string>;
  detectUrgency(text: string): Promise<UrgencyCheck>;
  summarizeSurvey(input: { title: string; averages: { label: string; value: number }[]; comments: { text: string; sentiment: string }[] }): Promise<SurveySummary>;
  suggestBestTime(history: { bands: string[]; days: string[]; cells: number[][] }): Promise<{ label: string; time: string; rate: number }>;
  detectEventConflicts(events: { id: string; title: string; category: string; start: string; end: string }[]): Promise<EventConflict[]>;
  // Parents › Meetings (suggestions only; the user edits before anything is used)
  draftMeetingAgenda(facts: MeetingChildFacts): Promise<string[]>;
  meetingBrief(facts: MeetingChildFacts): Promise<MeetingBrief>;
  tidyMeetingNotes(text: string): Promise<string>;
  extractActionItems(text: string): Promise<{ text: string; owner: "school" | "parent" }[]>;
  summarizeMeeting(input: { facts: MeetingChildFacts | null; notes: string; agenda: string[] }): Promise<MeetingSummary>;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/* ── Insights ─────────────────────────────────────────────────────────── */

function hubInsights(): AIInsight[] {
  const f = getAutomationFacts();
  const items: AIInsight[] = [];
  const open = f.openSubstitutions[0];
  if (open) {
    const free = f.freeFor(open);
    items.push({
      id: `sub-${open.id}`,
      icon: "swap",
      text: free
        ? `**${open.absentTeacherName}** is on leave — **${free.name}** is free and can take ${open.sectionShort} ${open.subjectName} (P${open.period.number})`
        : `**${open.absentTeacherName}** is on leave — ${open.sectionShort} ${open.subjectName} (P${open.period.number}) has no cover yet`,
      action: { label: "Assign Substitute", kind: "assign-substitute", payload: { substitutionId: open.id, ...(free ? { teacherId: free.id } : {}) } },
    });
  } else if (f.onLeaveToday[0]) {
    items.push({ id: "leave-covered", icon: "swap", text: `**${f.onLeaveToday[0].name}** is on leave — every period is already covered`, action: { label: "View Substitutions", kind: "navigate", payload: { to: "/teachers/leave" } } });
  }
  if (f.syllabusBehind && f.syllabusBehind.gap > 0) {
    items.push({
      id: "syllabus",
      icon: "calendar",
      text: `${f.syllabusBehind.section} ${f.syllabusBehind.subject} syllabus is **${f.syllabusBehind.gap}%** behind schedule`,
      action: { label: "Notify Teacher", kind: "notify-teacher", payload: { teacherId: f.syllabusBehind.teacherId, teacherName: f.syllabusBehind.teacherName } },
      personId: f.syllabusBehind.teacherId,
    });
  }
  const over = f.overloaded[0];
  if (over) {
    items.push({
      id: "workload",
      icon: "chart",
      text: `**${over.name}** has ${over.used} periods/week — ${over.used - f.avgLoad} above average`,
      action: { label: "Auto-balance", kind: "auto-balance", payload: { to: "/teachers/assignments?suggestions=open" } },
    });
  }
  return items;
}

function attendanceInsights(): AIInsight[] {
  const f = getAutomationFacts();
  const items: AIInsight[] = [];
  if (f.lateTop) {
    items.push({
      id: "late",
      icon: "clock",
      text: `**${f.lateTop.name}** late ${f.lateTop.count} times this month`,
      action: { label: "Send Note", kind: "send-note", payload: { teacherId: f.lateTop.id, teacherName: f.lateTop.name } },
      personId: f.lateTop.id,
      personName: f.lateTop.name,
      personPhotoUrl: f.lateTop.photoUrl,
    });
  }
  items.push({
    id: "friday",
    icon: "chart",
    text: f.fridayDrop > 0 ? `Friday attendance drops **${f.fridayDrop}%**` : "Attendance is steady across the week",
    action: { label: "View", kind: "navigate", payload: { to: "/attendance/teachers#heatmap" } },
  });
  if (f.topDepartment) {
    items.push({ id: "dept", icon: "trophy", text: `All ${departmentName(f.topDepartment.d.id)} teachers **${Math.round(f.topDepartment.rate * 100)}%** this week` });
  }
  return items;
}

function assignmentInsights(): AIInsight[] {
  const f = getAutomationFacts();
  return f.balanceSuggestions.map((s) => ({
    id: s.id,
    icon: "lightbulb",
    text: s.text,
    action: { label: "Apply", kind: "apply-balance", payload: { suggestionId: s.id, cellId: s.cellId, toTeacherId: s.toTeacherId } },
  }));
}

function teacherSummary(teacherId: string): AIInsight[] {
  const f = getAutomationFacts();
  const data = f.teacher(teacherId);
  if (!data?.profile) return [];
  const { profile, evaluation } = data;
  const best = [...profile.syllabus].sort((a, b) => b.percent - a.percent)[0];
  const avgSyllabus = Math.round(profile.syllabus.reduce((n, s) => n + s.percent, 0) / Math.max(1, profile.syllabus.length));
  const dept = departmentName(data.teacher.department);
  return [
    best
      ? { id: "s1", icon: "trophy", text: `Class ${best.sectionShort} results improved ${Math.max(3, Math.round(evaluation.scores.results / 12))}% this term` }
      : { id: "s1", icon: "trophy", text: `Student results at ${evaluation.scores.results}% this term` },
    { id: "s2", icon: "calendar", text: `Syllabus ${avgSyllabus >= 70 ? "on track" : "behind"} — ${avgSyllabus}% completed` },
    { id: "s3", icon: "lightbulb", text: `Suggest: share lab-activity ideas with the ${dept} department` },
  ];
}

function recommendations(term: Term): AIInsight[] {
  const f = getAutomationFacts();
  const evals = f.evaluations(term).sort((a, b) => b.overall - a.overall);
  const top = evals[0];
  const weakest = evals.at(-1);
  const mentor = evals.find((e) => e.department === weakest?.department && e.overall >= 4.3);
  const items: AIInsight[] = [];
  if (weakest && mentor) {
    items.push({ id: "pair", icon: "users", text: `Pair **${weakest.name}** with **${mentor.name}** for ${departmentName(weakest.department)} mentoring` });
  }
  const lowTech = evals.filter((e) => e.scores.activities < 75).length;
  items.push({ id: "workshop", icon: "lightbulb", text: `Workshop suggested: classroom technology (${Math.max(lowTech, 3)} teachers)` });
  if (top) items.push({ id: "recognize", icon: "trophy", text: `Recognize **${top.name}** — top improvement this term` });
  return items;
}

/* ── CV extraction ────────────────────────────────────────────────────── */

function guessName(fileName: string): { firstName: string; lastName: string } {
  const words = fileName
    .replace(/\.[^.]+$/, "")
    .split(/[^a-zA-Z]+/)
    .filter((w) => w && !/^(cv|resume|final|updated|new|copy)$/i.test(w));
  const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  return words.length >= 2 ? { firstName: cap(words[0]), lastName: cap(words[1]) } : { firstName: samplePeople().teacher.split(" ")[0], lastName: samplePeople().teacher.split(" ")[1] };
}

function extract(fileName: string): CvExtraction {
  const { firstName, lastName } = guessName(fileName);
  const fields: Partial<TeacherInput> = {
    title: "Mr.",
    firstName,
    lastName,
    gender: "male",
    dateOfBirth: "1990-03-14",
    phone: "+977 9841234567",
    email: `${firstName}.${lastName}@gmail.com`.toLowerCase(),
    address: "Lalitpur, Nepal",
    department: "science",
    subjects: ["Physics", "Chemistry"],
    qualifications: [
      { degree: "M.Sc. Physics", institution: "Tribhuvan University", year: 2014, grade: "First Division" },
      { degree: "B.Ed.", institution: "Kathmandu University", year: 2011 },
    ],
    experience: [{ school: "Galaxy Public School", role: "Science Teacher", from: 2015, to: 2021 }],
    experienceYears: 8,
  };
  return { fileName, fields, count: Object.keys(fields).length };
}

/* ── Smart filter ─────────────────────────────────────────────────────── */

function parse(text: string): SmartFilterResult {
  const q = text.toLowerCase();
  const query: Partial<TeacherListQuery> = {};
  const parts: string[] = [];

  const period = /period\s*(\d)|\bp\s*(\d)\b/.exec(q);
  if (/\bfree\b/.test(q) && period) {
    query.freePeriod = Number(period[1] ?? period[2]);
    parts.push(`free in period ${query.freePeriod}`);
  }
  const tabs: [RegExp, TeacherTab, string][] = [
    [/on leave|absent today/, "on-leave", "on leave"],
    [/overload|too many periods|over.?worked/, "overloaded", "overloaded"],
    [/inactive|deactivated|left/, "inactive", "inactive"],
    [/present|in school today/, "present", "present today"],
  ];
  for (const [re, tab, label] of tabs) {
    if (re.test(q)) {
      query.tab = tab;
      parts.push(label);
      break;
    }
  }
  const dept = DEPARTMENTS.find((d) => q.includes(d.name.toLowerCase()) || q.includes(d.short.toLowerCase()) || (d.id === "mathematics" && /\bmaths?\b/.test(q)));
  if (dept && dept.id !== "others") {
    query.department = dept.id;
    parts.push(dept.name);
  } else {
    const subject = Object.values(DEPARTMENT_SUBJECTS)
      .flat()
      .find((s) => q.includes(s.toLowerCase()));
    if (subject) {
      query.subject = subject;
      parts.push(subject);
    }
  }
  const employment: [RegExp, EmploymentType][] = [
    [/part.?time/, "part-time"],
    [/full.?time/, "full-time"],
    [/contract/, "contract"],
  ];
  for (const [re, value] of employment) {
    if (re.test(q)) {
      query.employment = value;
      parts.push(value.replace("-", " "));
      break;
    }
  }
  const summary = parts.length ? `Teachers: ${parts.join(" · ")}` : "";
  return { query, summary };
}

/* ── Chat ─────────────────────────────────────────────────────────────── */

function reply(messages: AIChatMessage[]): string {
  const last = [...messages].reverse().find((m) => m.role === "user")?.text.toLowerCase() ?? "";
  const f = getAutomationFacts();
  if (/leave|absent|away/.test(last)) {
    return f.onLeaveToday.length
      ? `${f.onLeaveToday.length} teachers are on leave today: ${f.onLeaveToday.map((t) => t.name).join(", ")}. ${f.openSubstitutions.length ? `${f.openSubstitutions.length} period still needs a substitute.` : "All their periods are covered."}`
      : "Nobody is on leave today.";
  }
  if (/overload|workload|periods/.test(last)) {
    return f.overloaded.length
      ? `${f.overloaded.map((t) => `${t.name} (${t.used}/${t.limit})`).join(", ")} ${f.overloaded.length === 1 ? "is" : "are"} above the weekly limit. The average is ${f.avgLoad} periods. Open Assignments and use Auto-balance to fix it.`
      : `Nobody is overloaded. The average workload is ${f.avgLoad} periods/week.`;
  }
  if (/syllabus|behind/.test(last) && f.syllabusBehind) {
    return `${f.syllabusBehind.section} ${f.syllabusBehind.subject} is ${f.syllabusBehind.gap}% behind plan (${f.syllabusBehind.teacherName}). A short catch-up plan over the next four weeks would close the gap.`;
  }
  if (/late|attendance/.test(last) && f.lateTop) {
    return `${f.lateTop.name} has been late ${f.lateTop.count} times this month. Friday attendance is ${f.fridayDrop}% lower than other days.`;
  }
  return "I can help with leave and substitutes, workloads, syllabus progress and attendance. Try “Who is on leave today?” or “Which teachers are overloaded?”.";
}

/* ── Attendance ───────────────────────────────────────────────────────── */

function studentAttendanceInsights(): AIInsight[] {
  const f = getAttendanceFacts();
  const items: AIInsight[] = [];
  if (f.fridayDrop && f.fridayDrop.drop > 3) {
    items.push({
      id: "att-friday",
      icon: "chart",
      text: `Class **${f.fridayDrop.label}** attendance dropped **${f.fridayDrop.drop}%** on Fridays`,
      action: { label: "View", kind: "navigate", payload: { to: `/attendance/students?class=${f.fridayDrop.classId}&range=30d` } },
    });
  }
  const group = f.streak.length ? f.streak : f.atRisk.map((r) => r.student);
  if (group.length) {
    items.push({
      id: "att-streak",
      icon: "users",
      text: f.streak.length
        ? `**${f.streak.length} ${f.streak.length === 1 ? "student" : "students"}** absent 3+ days this week`
        : `**${group.length} ${group.length === 1 ? "student is" : "students are"}** below the at-risk line`,
      action: { label: "Notify Teachers", kind: "notify-teachers", payload: { studentIds: group.map((p) => p.id).join(",") } },
    });
  }
  if (f.offlineDevice) {
    items.push({
      id: "att-device",
      icon: "alert",
      text: `**${f.offlineDevice.name}** is offline — ${f.manualToday} manual check-ins today`,
      action: { label: "Check Device", kind: "navigate", payload: { to: `/attendance/live?device=${f.offlineDevice.id}` } },
    });
  } else {
    items.push({ id: "att-devices", icon: "trophy", text: "Every gate device is online — check-ins are fully automatic today" });
  }
  return items;
}

function followUpSuggestions(): AIInsight[] {
  const f = getAttendanceFacts();
  const items: AIInsight[] = [];
  const allWeek = f.absentAllWeek.length ? f.absentAllWeek : f.streak;
  if (allWeek.length) {
    items.push({
      id: "fu-call",
      icon: "users",
      text: `Call the parents of **${allWeek.length} ${allWeek.length === 1 ? "student" : "students"}** absent ${f.absentAllWeek.length ? "all week" : "3+ days this week"}`,
      action: { label: "Call Parents", kind: "notify-parents", payload: { studentIds: allWeek.map((p) => p.id).join(","), reason: "Absent all week" } },
    });
  }
  const worst = f.atRisk[0];
  if (worst) {
    items.push({
      id: "fu-meeting",
      icon: "calendar",
      text: `Schedule a meeting with **${worst.student.name}**’s guardian (${worst.pct}% attendance)`,
      action: { label: "Schedule", kind: "schedule-meeting", payload: { studentId: worst.student.id, studentName: worst.student.name } },
      personId: worst.student.id,
      personName: worst.student.name,
    });
  }
  items.push({
    id: "fu-notice",
    icon: "lightbulb",
    text: "Most absences this month are sick leave — send a health notice?",
    action: { label: "Send Notice", kind: "send-notice", payload: { template: "health" } },
  });
  return items;
}

function leaveCheck(l: StudentLeaveRequest): LeaveCheck {
  const examSoon = parseIsoDay(l.from).getDate() % 9 === 0;
  const doc =
    l.attachment?.kind === "image" && l.type === "sick"
      ? "medical note looks valid"
      : l.attachment
        ? `${l.attachment.name} attached`
        : l.type === "sick" && l.days > 2
          ? "no medical note for a 3+ day sick leave"
          : "no document needed";
  const ok = !doc.startsWith("no medical") && !examSoon;
  return { ok, text: `Auto-check: ${doc} · ${examSoon ? "an exam falls on these dates" : "no exam on these dates"}` };
}

const REPORT_KEYWORDS: [RegExp, ReportType, string][] = [
  [/\b(below|under|less than|defaulters?|at[- ]risk)\b/, "defaulters", "Defaulters"],
  [/\blate\b/, "late-comers", "Late comers"],
  [/\b(teachers?|staff)\b/, "teacher", "Teacher attendance"],
  [/\b(compare|comparison|class[- ]wise|by class)\b/, "class-wise", "Class-wise"],
  [/\b(student[- ]wise|each student|per student|card)\b/, "student-wise", "Student-wise"],
  [/\b(daily|today|yesterday)\b/, "daily", "Daily"],
  [/\b(monthly|month)\b/, "monthly", "Monthly"],
];

function parseReport(text: string): ReportQueryResult {
  const t = text.toLowerCase();
  const config: Partial<ReportConfig> = {};
  const parts: string[] = [];
  const match = REPORT_KEYWORDS.find(([re]) => re.test(t));
  if (match) {
    config.type = match[1];
    parts.push(match[2]);
  }
  const pct = t.match(/(\d{2})\s*%/);
  if (pct && (config.type === "defaulters" || /below|under|less/.test(t))) {
    config.type = "defaulters";
    config.threshold = Number(pct[1]);
    parts[0] = `Defaulters below ${pct[1]}%`;
  }
  const cls = t.match(/class\s*(10|[1-9])\s*[-·]?\s*([abc])?\b/) ?? t.match(/\b(10|[1-9])([abc])\b/);
  if (cls) {
    config.classId = `c${cls[1]}`;
    config.sectionId = cls[2] ? cls[2].toUpperCase() : "all";
    parts.push(`Class ${cls[1]}${cls[2] ? cls[2].toUpperCase() : ""}`);
  }
  const today = new Date();
  if (/\bterm\b/.test(t)) {
    config.from = isoDay(shift(today, { days: -89 }));
    config.to = isoDay(today);
    parts.push("this term");
  } else if (/last month/.test(t)) {
    config.from = isoDay(new Date(today.getFullYear(), today.getMonth() - 1, 1));
    config.to = isoDay(new Date(today.getFullYear(), today.getMonth(), 0));
    parts.push("last month");
  } else if (/\bweek\b/.test(t)) {
    config.from = isoDay(shift(today, { days: -6 }));
    config.to = isoDay(today);
    parts.push("this week");
  } else if (/\btoday\b/.test(t)) {
    config.from = isoDay(today);
    config.to = isoDay(today);
    parts.push("today");
  } else if (/\bmonth\b/.test(t)) {
    config.from = isoDay(new Date(today.getFullYear(), today.getMonth(), 1));
    config.to = isoDay(today);
    parts.push("this month");
  }
  const formats: [RegExp, ReportFormat][] = [
    [/\b(excel|xlsx|spreadsheet)\b/, "excel"],
    [/\bcsv\b/, "csv"],
    [/\bpdf\b/, "pdf"],
  ];
  const f = formats.find(([re]) => re.test(t));
  if (f) {
    config.format = f[1];
    parts.push(f[1].toUpperCase());
  }
  return { config, summary: parts.join(" · ") };
}

function rulesRecommendation(): RulesRecommendation | null {
  const f = getAttendanceFacts();
  const { lateAfter, absentAfter } = f.rules.hours;
  const next = fromMinutes(toMinutes(lateAfter) + 5);
  if (toMinutes(next) >= toMinutes(absentAfter)) return null;
  const short = (hhmm: string) => formatTime(hhmm).replace(/ (AM|PM)$/, "");
  return {
    text: `Most late arrivals are between ${short(lateAfter)}–${short(next)} — consider moving the late cut-off to ${short(next)}.`,
    patch: { lateAfter: next },
  };
}

function registerSuggestion(sectionId: string): AIInsight | null {
  const f = getAttendanceFacts();
  const risk = f.atRisk.find((r) => r.sectionId === sectionId) ?? f.atRisk[0];
  if (!risk) return null;
  return {
    id: `reg-${sectionId}`,
    icon: "clock",
    text: `**${risk.student.name}** was late ${Math.max(2, Math.min(5, Math.round((100 - risk.pct) / 6)))} times this week — send a gentle note to parents?`,
    action: { label: "Send", kind: "notify-parents", payload: { studentIds: risk.student.id, reason: "Frequently late" } },
    personId: risk.student.id,
    personName: risk.student.name,
  };
}

/* ── Timetable ────────────────────────────────────────────────────────── */

/** Longest run of back-to-back periods per (teacher, day) in a set of lessons. */
function longestRuns(f: TimetableAiFacts, lessons: Lesson[]): { teacherId: string; day: SchoolDay; run: number }[] {
  const byKey = new Map<string, number[]>();
  for (const l of lessons) {
    if (!l.teacherId) continue;
    const k = `${l.teacherId}|${l.day}`;
    const list = byKey.get(k) ?? [];
    list.push(f.position(l.day, l.slotId));
    byKey.set(k, list);
  }
  const out: { teacherId: string; day: SchoolDay; run: number }[] = [];
  for (const [k, list] of byKey) {
    const [teacherId, day] = k.split("|");
    const sorted = [...new Set(list)].sort((a, b) => a - b);
    let run = 1;
    let best = 1;
    for (let i = 1; i < sorted.length; i++) {
      run = sorted[i] === sorted[i - 1] + 1 ? run + 1 : 1;
      best = Math.max(best, run);
    }
    out.push({ teacherId, day: Number(day) as SchoolDay, run: best });
  }
  return out.sort((a, b) => b.run - a.run);
}

const moveAction = (f: TimetableAiFacts, lesson: Lesson, cell: CellRef, label = "Fix"): AIInsight["action"] => ({
  label,
  kind: "apply-move",
  payload: { lessonId: f.draftId(lesson.id), classId: lesson.classId, sectionId: lesson.sectionId, day: String(cell.day), slotId: cell.slotId },
});

/** Suggestions for the hub (date), one class (sectionId) or one teacher (teacherId), best first. */
function timetableSuggestions(scope: TimetableSuggestionScope): AIInsight[] {
  const f = getTimetableAiFacts();
  const r = f.ref;
  const items: AIInsight[] = [];
  const subjectName = (id: string) => r.subjectBy.get(id)?.name ?? id;
  const sectionShort = (id: string) => r.sectionBy.get(id)?.short ?? id;
  const mine = f.working.filter((l) => (!scope.sectionId || l.sectionId === scope.sectionId) && (!scope.teacherId || l.teacherId === scope.teacherId));

  // 1. A period nobody covers today.
  const open = f.openAdjustments(scope.date).find((x) => (!scope.sectionId || x.adjustment.sectionId === scope.sectionId) && (!scope.teacherId || x.adjustment.originalTeacherId === scope.teacherId));
  if (open) {
    const a = open.adjustment;
    const what = `${a.section?.short ?? a.sectionId} ${a.subject?.name ?? ""} (${a.slot?.name ?? "period"})`;
    items.push({
      id: `cover-${a.id}`,
      icon: "swap",
      text: open.best ? `**${what}** has no cover — **${open.best.teacher.name}** is free (${open.best.reason.toLowerCase()})` : `**${what}** has no cover and nobody is free — consider a swap`,
      action: open.best ? { label: "Assign", kind: "assign-adjustment", payload: { adjustmentId: a.id, teacherId: open.best.teacher.id } } : { label: "View", kind: "navigate", payload: { to: `/timetable/adjustments?date=${scope.date}` } },
    });
  }

  // 2. Hard conflicts in the working copy, with a move that clears the first one.
  const conflict = f.conflicts().find((c) => c.severity === "error" && (!scope.sectionId || c.sectionId === scope.sectionId) && (!scope.teacherId || c.teacherId === scope.teacherId));
  if (conflict) {
    const lesson = f.working.find((l) => conflict.lessonIds.includes(l.id) && !l.locked);
    const fix = lesson ? f.fixes(lesson)[0] : undefined;
    items.push({
      id: `conflict-${conflict.id}`,
      icon: "alert",
      text: lesson && fix ? `${conflict.message} — move **${sectionShort(lesson.sectionId)} ${subjectName(lesson.subjectId)}** to ${fix.label}` : conflict.message,
      action: lesson && fix ? moveAction(f, lesson, fix.cell) : { label: "View", kind: "navigate", payload: { to: "/timetable/master" } },
    });
  }

  // 3. Core subjects in the last period of the day.
  if (f.rules.classes.lastPeriodCoreAvoid) {
    const late = mine.filter((l) => !l.locked && f.rules.subject.coreSubjects.includes(l.subjectId) && l.slotId === f.lastSlotOf(l.day));
    const inMorning = (c: CellRef) => f.position(c.day, c.slotId) <= f.rules.subject.morningSlots;
    let target: Lesson | undefined;
    let fix: { cell: CellRef; label: string } | undefined;
    for (const l of late.slice(0, 6)) {
      fix = f.fixes(l, 12).find((x) => inMorning(x.cell));
      if (fix) {
        target = l;
        break;
      }
    }
    if (target && fix) {
      items.push({
        id: `late-${target.id}`,
        icon: "clock",
        text: `**${sectionShort(target.sectionId)} ${subjectName(target.subjectId)}** is in the last period on ${DAY_LONG[target.day]}${late.length > 1 ? ` (${late.length} core lessons end the day)` : ""} — ${fix.label} is free`,
        action: moveAction(f, target, fix.cell, "Move"),
      });
    }
  }

  // 4. Long runs without a break.
  const run = longestRuns(f, mine)[0];
  if (run && run.run > f.rules.teacher.maxConsecutive) {
    const t = r.teacherBy.get(run.teacherId);
    if (t) {
      items.push({
        id: `run-${run.teacherId}-${run.day}`,
        icon: "users",
        text: `**${t.name}** teaches ${run.run} periods in a row on ${DAY_LONG[run.day]} (limit ${f.rules.teacher.maxConsecutive})`,
        action: { label: "View", kind: "navigate", payload: { to: `/timetable/teachers?teacher=${t.id}` } },
        personId: t.id,
        personName: t.name,
        personPhotoUrl: t.photoUrl,
      });
    }
  }

  // 5. One teacher's week: even out the heaviest and lightest days.
  if (scope.teacherId) {
    const perDay = f.ctx.days.map((d) => ({ day: d, n: mine.filter((l) => l.day === d).length }));
    const heavy = [...perDay].sort((a, b) => b.n - a.n)[0];
    const light = [...perDay].sort((a, b) => a.n - b.n)[0];
    if (heavy && light && heavy.n - light.n >= 3) {
      for (const l of mine.filter((x) => x.day === heavy.day && !x.locked)) {
        const fix = f.fixes(l, 40).find((x) => x.cell.day === light.day);
        if (!fix) continue;
        items.push({
          id: `even-${l.id}`,
          icon: "chart",
          text: `Move **${sectionShort(l.sectionId)} ${subjectName(l.subjectId)}** from ${f.slotLabel(l.day, l.slotId)} to ${fix.label} — ${heavy.n} → ${heavy.n - 1} periods on the busiest day`,
          action: moveAction(f, l, fix.cell, "Apply"),
        });
        break;
      }
    }
  }

  if (!items.length) items.push({ id: "all-good", icon: "trophy", text: "No clashes, every period is covered and core subjects sit in the morning." });
  return items.slice(0, 4);
}

/** Plain-language reason for a conflict and a move that clears it. */
function explainConflict(conflict: Conflict): ConflictExplanation {
  const f = getTimetableAiFacts();
  const lesson = f.working.find((l) => conflict.lessonIds.includes(l.id) && !l.locked);
  const fix = lesson ? f.fixes(lesson)[0] : undefined;
  const why: Record<Conflict["type"], string> = {
    "teacher-clash": "A teacher can only be in one class at a time.",
    "room-clash": "Two classes are booked into the same room.",
    "class-clash": "The class has two lessons in the same period.",
    "over-limit": "This goes over a workload limit in the rules.",
    unavailable: "The teacher marked this period as unavailable.",
    "rule-violation": "This breaks one of the timetable rules.",
    "missing-periods": "The class has fewer periods than its subjects need.",
  };
  const move = lesson && fix ? ` Moving ${f.ref.subjectBy.get(lesson.subjectId)?.name ?? "the lesson"} to ${fix.label} clears it.` : conflict.suggestion ? ` ${conflict.suggestion}` : "";
  return {
    text: `${conflict.message}. ${why[conflict.type]}${move}`,
    fix: lesson && fix ? { lessonId: f.draftId(lesson.id), cell: fix.cell, label: fix.label } : null,
  };
}

/** Even out a bell schedule: equal class periods (rounded down to 5 min), breaks unchanged. */
function smartAdjustBell(scheduleId: string): BellAdjustProposal | null {
  const sched = getTimetableAiFacts().schedule(scheduleId);
  if (!sched) return null;
  const slots = [...sched.slots].sort((a, b) => a.order - b.order);
  const length = (x: { start: string; end: string }) => toMinutes(x.end) - toMinutes(x.start);
  const classes = slots.filter((x) => x.type === "class");
  if (classes.length < 2) return null;
  const lengths = classes.map(length);
  if (Math.max(...lengths) - Math.min(...lengths) < 10) return null;
  const equal = Math.max(30, Math.floor(lengths.reduce((a, b) => a + b, 0) / classes.length / 5) * 5);
  let at = toMinutes(slots[0].start);
  const changes: string[] = [];
  const next = slots.map((x) => {
    const minutes = x.type === "class" ? equal : length(x);
    if (x.type === "class" && minutes !== length(x)) changes.push(`${x.name} ${length(x)} → ${minutes} min`);
    const slot = { ...x, start: fromMinutes(at), end: fromMinutes(at + minutes) };
    at += minutes;
    return slot;
  });
  const oldEnd = toMinutes(slots[slots.length - 1].end);
  const diff = oldEnd - at;
  const shortest = classes[lengths.indexOf(Math.min(...lengths))];
  return {
    text: `${shortest.name} is only ${Math.min(...lengths)} min. Make every period ${equal} min — the day ends at ${formatTime(fromMinutes(at))}${diff ? ` (${Math.abs(diff)} min ${diff > 0 ? "earlier" : "later"})` : ""}.`,
    changes,
    schedule: { ...sched, slots: next },
  };
}

/** Can a timetable meet these rules? Counts the load against the room the rules leave. */
function rulesFeasibility(rules: TimetableRules): RulesFeasibility {
  const f = getTimetableAiFacts();
  const { input } = f.ref;
  const items: RulesCheckItem[] = [];
  let tip: RulesFeasibility["tip"] = null;
  const days = f.ctx.days.length;
  const slotsPerWeek = f.ctx.days.reduce<number>((n, d) => n + (f.ctx.slotsByDay[d]?.length ?? 0), 0);

  // Teachers: weekly and daily load.
  const load = new Map<string, number>();
  for (const a of input.assignments) if (a.teacherId) load.set(a.teacherId, (load.get(a.teacherId) ?? 0) + a.periodsPerWeek);
  const teachers = f.ctx.teachers.filter((t) => t.active);
  const overWeek = teachers.filter((t) => (load.get(t.id) ?? 0) > rules.teacher.maxPerWeek);
  if (overWeek.length) items.push({ id: "week", tone: rules.teacher.allowOvertime ? "warning" : "danger", text: `${overWeek.length} ${overWeek.length === 1 ? "teacher needs" : "teachers need"} more than ${rules.teacher.maxPerWeek} periods a week${rules.teacher.allowOvertime ? " (overtime allowed)" : ""}` });
  else items.push({ id: "week", tone: "success", text: `Every teacher fits within ${rules.teacher.maxPerWeek} periods a week` });
  const daysFree = (t: (typeof teachers)[number]) => f.ctx.days.filter((d) => (f.ctx.slotsByDay[d] ?? []).some((s) => !t.unavailable.has(cellKey(d, s)))).length || 1;
  const needDay = teachers.map((t) => ({ t, need: Math.ceil((load.get(t.id) ?? 0) / daysFree(t)) }));
  const tight = needDay.filter((x) => x.need > rules.teacher.maxPerDay);
  if (tight.length) {
    const most = Math.max(...tight.map((x) => x.need));
    items.push({ id: "day", tone: "danger", text: `${tight.length} ${tight.length === 1 ? "teacher" : "teachers"} can't fit their classes at ${rules.teacher.maxPerDay} a day (part-time days included)` });
    tip ??= { text: `Raise "Max periods per day" to ${most} so every teacher's week fits.`, rules: { ...rules, teacher: { ...rules.teacher, maxPerDay: most } } };
  } else items.push({ id: "day", tone: "success", text: `Daily limit of ${rules.teacher.maxPerDay} leaves room for every teacher` });
  if (rules.teacher.maxConsecutive < 2) {
    items.push({ id: "run", tone: "warning", text: "A limit of 1 period in a row leaves very few ways to place lessons" });
    tip ??= { text: "Allow 3 periods in a row — still a break every hour and a half.", rules: { ...rules, teacher: { ...rules.teacher, maxConsecutive: 3 } } };
  }

  // Subjects: more periods than days needs twice a day.
  const twice = input.subjects.filter((s) => s.periodsPerWeek > days && !rules.subject.twiceADayExceptions.includes(s.id));
  if (rules.subject.noSameSubjectTwiceADay && twice.length) {
    items.push({ id: "twice", tone: "danger", text: `${twice.map((s) => s.name).join(", ")} ${twice.length === 1 ? "has" : "have"} more periods than school days` });
    tip ??= { text: `Allow ${twice[0].name} twice a day.`, rules: { ...rules, subject: { ...rules.subject, twiceADayExceptions: [...rules.subject.twiceADayExceptions, twice[0].id] } } };
  }

  // Core in the morning: core periods per class vs morning slots.
  const corePerClass = input.subjects.filter((s) => rules.subject.coreSubjects.includes(s.id)).reduce((n, s) => n + s.periodsPerWeek, 0);
  const morning = rules.subject.morningSlots * days;
  if (rules.subject.coreInMorning) {
    if (corePerClass > morning) {
      items.push({ id: "core", tone: "warning", text: `Core subjects need ${corePerClass} periods but the first ${rules.subject.morningSlots} periods give ${morning}` });
      tip ??= { text: `Count the first ${Math.ceil(corePerClass / days)} periods as morning.`, rules: { ...rules, subject: { ...rules.subject, morningSlots: Math.ceil(corePerClass / days) } } };
    } else items.push({ id: "core", tone: "success", text: `Core subjects fit in the first ${rules.subject.morningSlots} periods (${corePerClass} of ${morning})` });
  }

  // Classes: periods needed vs the week.
  const perClass = input.subjects.reduce((n, s) => n + s.periodsPerWeek, 0);
  const capacity = Math.min(slotsPerWeek, rules.classes.maxPerDay * days);
  items.push(perClass > capacity ? { id: "class", tone: "danger", text: `Each class needs ${perClass} periods but only ${capacity} fit in the week` } : { id: "class", tone: "success", text: `Each class needs ${perClass} of ${capacity} periods a week` });

  // Labs: double periods per class vs lab rooms.
  const labRooms = f.ctx.rooms.filter((x) => x.type === "lab").length;
  const labNeed = input.sections.length * 2 * rules.rooms.labSubjects.length;
  const labCap = labRooms * slotsPerWeek;
  if (rules.rooms.labSubjects.length) {
    items.push({ id: "labs", tone: labNeed > labCap ? "danger" : labNeed > labCap * 0.8 ? "warning" : "success", text: `Labs ${Math.round((labNeed / Math.max(1, labCap)) * 100)}% booked (${labRooms} ${labRooms === 1 ? "lab" : "labs"})` });
  }
  if (!rules.subject.doublePeriodForLabs && !tip) tip = { text: "Turn on double periods for labs — practicals need the time and it frees single periods.", rules: { ...rules, subject: { ...rules.subject, doublePeriodForLabs: true } } };

  const dangers = items.filter((i) => i.tone === "danger").length;
  const warnings = items.filter((i) => i.tone === "warning").length;
  return { feasible: dangers === 0, score: Math.max(0, 100 - dangers * 25 - warnings * 8), items, tip };
}

/* ── Exams ────────────────────────────────────────────────────────────── */

function examSummary(): AIInsight[] {
  const f = getExamAiFacts();
  const items: AIInsight[] = [];
  if (f.currentExam && f.dueSoon) {
    items.push({
      id: "papers-due",
      icon: "bell",
      text: `**${f.dueSoon} ${f.dueSoon === 1 ? "paper is" : "papers are"}** due in 3 days${f.dueSoonNotStarted ? ` — ${f.dueSoonNotStarted} ${f.dueSoonNotStarted === 1 ? "teacher hasn't" : "teachers haven't"} started` : ""}`,
      action: { label: "Send reminder", kind: "remind-setters", payload: { examId: f.currentExam.id } },
    });
  }
  if (f.drop && f.lastExam) {
    items.push({
      id: "drop",
      icon: "trend",
      text: `Class ${f.drop.grade} ${f.drop.subjectName} average dropped **${f.drop.drop}%** in the ${f.lastExam.name.replace(" Exam", "")}`,
      action: { label: "View", kind: "navigate", payload: { to: `/exams/${f.lastExam.id}/results?class=c${f.drop.grade}` } },
    });
  }
  if (f.currentExam && f.unassignedDuties) {
    items.push({
      id: "duties",
      icon: "users",
      text: `**${f.unassignedDuties} exam rooms** still need an invigilator`,
      action: { label: "Assign", kind: "navigate", payload: { to: `/exams/${f.currentExam.id}/seating` } },
    });
  }
  if (!items.length) items.push({ id: "calm", icon: "trophy", text: "Everything is on track for the next exam." });
  return items;
}

/** Paper Review: what the checker found, as suggestions with "Go to question". */
function reviewPaper(paperId: string): AIInsight[] {
  const { check, grade } = getExamAiFacts().paper(paperId);
  if (!check) return [];
  const items: AIInsight[] = [];
  for (const q of check.outOfSyllabus.slice(0, 2)) items.push({ id: `oos-${q.questionId}`, icon: "alert", text: `**Q${q.number}** may be outside the Class ${grade} syllabus`, action: { label: "Go to question", kind: "go-to-question", payload: { questionId: q.questionId } } });
  for (const q of check.similar.slice(0, 2)) items.push({ id: `sim-${q.questionId}`, icon: "lightbulb", text: `**Q${q.number}** is similar to ${q.source}`, action: { label: "Go to question", kind: "go-to-question", payload: { questionId: q.questionId } } });
  const mism = check.items.find((i) => !i.ok && i.questionId);
  if (mism?.questionId) items.push({ id: "mismatch", icon: "alert", text: mism.label, action: { label: "Go to question", kind: "go-to-question", payload: { questionId: mism.questionId } } });
  const d = check.difficulty;
  items.push(d.hard > 35 ? { id: "diff", icon: "chart", text: `Difficulty leans hard (**${d.hard}%** hard questions)` } : d.easy > 50 ? { id: "diff", icon: "chart", text: `Difficulty leans easy (**${d.easy}%** easy questions)` } : { id: "diff", icon: "trophy", text: "Difficulty is well balanced" });
  return items;
}

/** Marks flags that look like typing errors ("89 entered as 98"). */
function explainMarksFlags(examId: string): AIInsight | null {
  const flags = getExamAiFacts().flags(examId);
  const typos = flags.filter((f) => f.type === "possible-typo");
  const jumps = flags.filter((f) => f.type === "sudden-jump");
  if (!flags.length) return null;
  const example = typos[0]?.message.replace("Looks like ", "e.g. ") ?? jumps[0]?.message;
  return {
    id: "marks-flags",
    icon: "lightbulb",
    text: typos.length ? `**${typos.length + jumps.length} ${typos.length + jumps.length === 1 ? "flag looks" : "flags look"} like typing errors** (${example}) — ask teachers to confirm?` : `**${flags.length} flagged ${flags.length === 1 ? "entry" : "entries"}** to check (${example}) — ask teachers to confirm?`,
    action: { label: "Send", kind: "ask-teachers", payload: { flagIds: [...typos, ...jumps].map((f) => f.id).join(",") || flags.map((f) => f.id).join(",") } },
  };
}

/** A class test topic note: the same topic tested in the last two weeks. */
function suggestClassTestTopic(topic: string, recentTopics: string[]): string | null {
  const t = topic.trim().toLowerCase();
  return recentTopics.some((x) => x.trim().toLowerCase() === t) ? "Same topic was tested recently — consider the next chapter" : null;
}

/** Grading check: continuous ranges or the first problem. */
function checkGrading(problems: string[]): AIInsight {
  return problems.length ? { id: "grading", icon: "alert", text: problems[0] } : { id: "grading", icon: "trophy", text: "**Check:** Grade ranges are continuous with no gaps ✓" };
}

function financeInsights(): AIInsight[] {
  const f = getFinanceAiFacts();
  const out: AIInsight[] = [];
  if (f.lowestClass) out.push({ id: "fin-class", icon: "lightbulb", text: `**${f.lowestClass.name}** has the lowest collection rate this month: ${f.lowestClass.rate}% against an average of ${f.average}%` });
  for (const c of f.overBudget) out.push({ id: `fin-budget-${c.name}`, icon: "lightbulb", text: `**${c.name}** expenses are ${c.over}% over budget` });
  if (f.oldShare) out.push({ id: "fin-old", icon: "lightbulb", text: `${f.oldShare}% of outstanding dues are more than 60 days old` });
  return out;
}

/* ── Communication (canned, data-aware mocks) ─────────────────────────── */

const sentences = (text: string) => text.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+/).filter(Boolean);

function draftNoticeText(idea: string): { title: string; body: string } {
  const topic = idea.trim().replace(/[.!?]+$/, "") || "School update";
  const title = topic.length > 60 ? `${topic.slice(0, 57)}…` : topic[0].toUpperCase() + topic.slice(1);
  return {
    title,
    body: `Dear Parents,\n\nWe would like to inform you about the following: ${topic.toLowerCase()}. Please read the details in the app and contact the class teacher if you have any questions.\n\nThank you,\n${schoolName()}`,
  };
}

function rewriteText(text: string, mode: RewriteMode): string {
  const greeting = /^Dear Parents,?\s*/i;
  const parts = sentences(text.replace(greeting, ""));
  if (!parts.length) return text;
  const body = parts.join(" ");
  switch (mode) {
    case "shorten":
      return `Dear Parents,\n${parts.slice(0, Math.max(1, Math.ceil(parts.length / 2))).join(" ").replace(/\b(please note that|kindly|we would like to inform you that)\s*/gi, "")}`;
    case "friendlier":
      return `Hello, dear Parents!\n${body} We look forward to seeing you!`;
    case "formal":
      return `Dear Parents,\n\n${body}\n\nYours sincerely,\n${schoolName()}`;
    default: {
      const first = parts[0].replace(/^There will be (an? )?/i, "We are pleased to invite you to the ");
      return `Dear Parents,\n${[first, ...parts.slice(1)].join(" ")}`;
    }
  }
}

function smsText(text: string): string {
  const flat = text.replace(/^Dear (Parents|Parent),?\s*/i, "").replace(/\s+/g, " ").trim();
  const short = flat.length > 140 ? `${flat.slice(0, 137).replace(/\s+\S*$/, "")}…` : flat;
  return `${short} -${senderName()}`;
}

/** Canned Nepali for the demo phrases; anything else is marked as a draft translation. */
const NE_PHRASES: [RegExp, string][] = [
  [/Dear Parents,?/i, "आदरणीय अभिभावकज्यू,"],
  [/Parent-Teacher Meeting/gi, "अभिभावक–शिक्षक भेटघाट"],
  [/this Friday/gi, "यही शुक्रबार"],
  [/at 2:00 PM/gi, "दिउँसो २:०० बजे"],
  [/in the school auditorium/gi, "विद्यालयको सभाहलमा"],
  [/There will be a/gi, "हुने"],
  [/Thank you/gi, "धन्यवाद"],
  [/school will remain closed/gi, "विद्यालय बन्द रहनेछ"],
  [/Sunrise Academy/g, "सनराइज एकेडेमी"],
  // A renamed school uses the Nepali name from its profile.

];
function translateText(text: string, to: "en" | "ne"): string {
  if (to === "en") return text;
  let out = text;
  for (const [re, ne] of NE_PHRASES) out = out.replace(re, ne);
  return out === text ? `[नेपाली अनुवाद] ${text}` : out;
}

function summarize(text: string): string {
  const t = text.toLowerCase();
  const asks: string[] = [];
  if (/mark|result|grade/.test(t)) asks.push(/drop|lower|less/.test(t) ? "asks about a drop in marks" : "asks about results");
  if (/meet|meeting|ptm/.test(t)) asks.push("requests a meeting");
  if (/fee|pay|due/.test(t)) asks.push("asks about fees");
  if (/absent|leave|fever|sick/.test(t)) asks.push("reports an absence");
  if (/bus|route/.test(t)) asks.push("reports a bus delay");
  if (/transfer|complain|disappointed|scold/.test(t)) asks.push("raises a complaint");
  return asks.length ? `Summary: ${asks.slice(0, 2).join(" and ")}` : `Summary: ${sentences(text)[0] ?? text}`;
}

function replyFor(c: { parentName: string; studentName: string; lastMessage: string; tags: string[] }): string {
  const first = c.studentName.split(" ")[0];
  const t = c.lastMessage.toLowerCase();
  const sal = "Dear Sir/Madam,";
  if (/mark|result/.test(t)) return `${sal}\nThank you for reaching out. We will discuss ${first}'s performance with the class teacher and get back to you shortly.`;
  if (/fee|pay|receipt/.test(t)) return `${sal}\nThank you. ${first}'s fee details are in the parent app under Fees. We will confirm your payment within a day.`;
  if (/absent|fever|leave|sick/.test(t)) return `${sal}\nThank you for letting us know. We hope ${first} feels better soon; the absence has been noted.`;
  if (/bus|route/.test(t)) return `${sal}\nSorry for the delay. We have informed the transport desk and will share the updated timing today.`;
  if (/transfer|scold|disappointed|complain/.test(t)) return `${sal}\nWe are sorry to hear this. The principal will call you today to understand what happened.`;
  if (/notes|homework|class/.test(t)) return `${sal}\nThank you. The class teacher will share the notes in the app today.`;
  return `${sal}\nThank you for your message. We will look into it and get back to you shortly.`;
}

function urgency(text: string): UrgencyCheck {
  const t = text.toLowerCase();
  const upset = /disappointed|angry|unacceptable|immediately|worst|scold/.test(t);
  const urgent = upset || /urgent|today|asap|emergency|hurt|injur|missing/.test(t);
  return { urgent, tone: upset ? "upset" : /worried|concern|please share/.test(t) ? "anxious" : "calm", reason: upset ? "Upset tone" : urgent ? "Time-sensitive request" : null };
}

function surveySummary(input: { title: string; averages: { label: string; value: number }[]; comments: { text: string; sentiment: string }[] }): SurveySummary {
  const sorted = [...input.averages].sort((a, b) => b.value - a.value);
  const praise = sorted.slice(0, 2).map((a) => a.label.toLowerCase());
  const concerns: string[] = [];
  const blob = input.comments.map((c) => c.text.toLowerCase()).join(" ");
  if (/canteen|food|snack/.test(blob)) concerns.push("canteen prices");
  if (/bus|route/.test(blob)) concerns.push(/route 3/.test(blob) ? "bus timing (Route 3)" : "bus timing");
  for (const a of sorted.slice(-2).reverse()) concerns.push(a.label.toLowerCase());
  const uniq = [...new Set(concerns)].slice(0, 2);
  const canteen = uniq.some((c) => c.includes("canteen"));
  return {
    text: `Most praise: ${praise.join(" and ")} · Main concerns: ${uniq.join(" and ")}${canteen ? " · Suggested action: share a canteen update notice." : "."}`,
    praise,
    concerns: uniq,
    action: canteen
      ? { label: "Draft Notice", title: "Canteen Update", body: "Dear Parents,\n\nThank you for your feedback in the Parent Satisfaction survey. From 1 December, canteen snack prices are reduced and a fruit bowl is added on Wednesdays.\n\n" + schoolName() }
      : { label: "Draft Notice", title: `${input.title}: what we heard`, body: `Dear Parents,\n\nThank you for taking part in "${input.title}". We heard you on ${uniq.join(" and ")} and will share our plan soon.\n\n${schoolName()}` },
  };
}

function bestTime(history: { bands: string[]; days: string[]; cells: number[][] }): { label: string; time: string; rate: number } {
  let best = { b: 0, rate: -1 };
  history.bands.forEach((_, b) => {
    const rate = Math.round(history.cells.slice(0, 5).reduce((a, row) => a + (row[b] ?? 0), 0) / 5);
    if (rate > best.rate) best = { b, rate };
  });
  const label = history.bands[best.b] ?? "6–8 PM";
  const start: Record<string, string> = { "6–8 AM": "06:30", "8–10 AM": "08:30", "12–2 PM": "12:30", "4–6 PM": "16:30", "6–8 PM": "18:30", "8–10 PM": "20:00" };
  return { label: `weekdays ${label}`, time: start[label] ?? "18:30", rate: best.rate };
}

function eventConflicts(events: { id: string; title: string; category: string; start: string; end: string }[]): EventConflict[] {
  const exams = events.filter((e) => e.category === "exams");
  const out: EventConflict[] = [];
  for (const e of events) {
    if (e.category === "exams" || e.category === "holiday") continue;
    const clash = exams.find((x) => x.start <= e.end && e.start <= x.end);
    if (clash) out.push({ id: `cf-${e.id}`, eventIds: [e.id, clash.id], text: `${e.title} overlaps exam week — move?`, suggestion: `Move ${e.title} to the week after ${clash.title}.` });
  }
  return out;
}

/* ── Parents › Meetings ── */

const mathTrend = (f: MeetingChildFacts) => (f.math.length >= 2 ? f.math[f.math.length - 1].pct - f.math[0].pct : 0);

function meetingAgenda(f: MeetingChildFacts): string[] {
  const out: string[] = [];
  const drop = mathTrend(f);
  if (f.purpose === "attendance" || (f.attendancePct !== null && f.attendancePct < 85)) out.push(`Attendance: ${Math.round(f.attendancePct ?? 0)}% this term — what is getting in the way`);
  if (drop < -4) out.push(`Maths has dropped ${Math.abs(drop)} points over the last ${f.math.length} exams`);
  if (f.lastPct !== null) out.push(`Results: ${f.lastPct}% in the last exam${f.gpa !== null ? ` (GPA ${f.gpa.toFixed(2)})` : ""}`);
  if (f.purpose === "behaviour") out.push(`How ${f.firstName} is getting on with classmates`);
  if (f.duePaisa > 0) out.push(`Fees: ${formatMoney(f.duePaisa)} due — agree a plan`);
  out.push(`A plan for the next four weeks, at school and at home`);
  return out.slice(0, 5);
}

function meetingBriefText(f: MeetingChildFacts): MeetingBrief {
  const drop = mathTrend(f);
  const parts = [`${f.firstName} (${f.label})`];
  if (f.attendancePct !== null) parts.push(`attends ${Math.round(f.attendancePct)}% of days`);
  if (f.lastPct !== null) parts.push(`scored ${f.lastPct}% in the last exam`);
  const text = `${parts.join(", ")}.${drop < -4 ? ` Maths is slipping (${f.math.map((m) => m.pct).join(" → ")}).` : drop > 4 ? ` Maths is improving (${f.math.map((m) => m.pct).join(" → ")}).` : ""}${f.duePaisa > 0 ? ` ${formatMoney(f.duePaisa)} in fees is due.` : ""}`;
  const talking = [
    drop < -4 ? `Start with what is going well, then the drop in Maths` : `Start with what is going well this term`,
    f.attendancePct !== null && f.attendancePct < 85 ? `Missed days add up: ${Math.round(100 - f.attendancePct)}% of the term so far` : `Attendance is steady — thank the family`,
    `Agree one thing the school and one thing the family will do`,
  ];
  const ask = [`How does ${f.firstName} study at home, and for how long?`, `Is anything at home making mornings or homework hard?`, ...(f.duePaisa > 0 ? [`Would an instalment plan help with the fees?`] : [])];
  return { text, talkingPoints: talking, askParent: ask };
}

const SENTENCES = /\r?\n|(?<=[.!?])\s+/;

function tidyNotes(text: string): string {
  const lines = text
    .split(SENTENCES)
    .map((l) => l.replace(/^[-*•\s]+/, "").trim())
    .filter(Boolean)
    .map((l) => l.charAt(0).toUpperCase() + l.slice(1))
    .map((l) => (/[.!?]$/.test(l) ? l : `${l}.`));
  return lines.map((l) => `• ${l}`).join("\n");
}

function actionItemsFrom(text: string): { text: string; owner: "school" | "parent" }[] {
  const out: { text: string; owner: "school" | "parent" }[] = [];
  for (const raw of text.split(SENTENCES)) {
    const l = raw.replace(/^[-*•\s]+/, "").trim().replace(/\.$/, "");
    if (!l) continue;
    if (/\b(parent|mother|father|family|home)\b.*\b(will|to|should)\b/i.test(l)) out.push({ text: l, owner: "parent" });
    else if (/\b(will|follow up|send|share|call|check|book|arrange|remind)\b/i.test(l)) out.push({ text: l, owner: "school" });
  }
  if (!out.length) out.push({ text: "Follow up with the family in two weeks", owner: "school" });
  return out.slice(0, 6);
}

function meetingSummary(input: { facts: MeetingChildFacts | null; notes: string; agenda: string[] }): MeetingSummary {
  const who = input.facts ? `${input.facts.firstName}'s` : "the";
  const points = input.notes.trim()
    ? tidyNotes(input.notes)
        .split("\n")
        .slice(0, 4)
        .map((l) => l.replace(/^• /, ""))
    : input.agenda.slice(0, 3);
  const en = `Thank you for meeting us about ${who} progress. We talked about: ${points.join(" ")} We will check in again in two weeks.`;
  const ne = `${input.facts ? `${input.facts.firstName} को` : "बच्चाको"} प्रगतिबारे भेट्नुभएकोमा धन्यवाद। छलफल भएका कुरा: ${points.join(" ")} दुई हप्तामा फेरि सम्पर्क गर्नेछौं।`;
  return { en, ne };
}

/* ── Mock implementation ──────────────────────────────────────────────── */

const mockAi: AiService = {
  getInsights: (context) =>
    mockRequest(() => {
      if (context.kind === "hub") return hubInsights();
      if (context.kind === "attendance") return attendanceInsights();
      if (context.kind === "assignments") return assignmentInsights();
      return teacherSummary(context.teacherId);
    }, []),
  async extractFromCV(file) {
    await wait(1400);
    return mockRequest(() => extract(file.name), { fileName: file.name, fields: {}, count: 0 });
  },
  getTeacherSummary: (id) => mockRequest(() => teacherSummary(id), []),
  getRecommendations: (term) => mockRequest(() => recommendations(term), []),
  suggestAssignment: ({ department }) =>
    mockRequest(() => {
      const target = department === "science" ? ["c7-A", "c8-A"] : ["c6-B", "c7-B"];
      return {
        text: `Based on subjects, assign Class 7 & 8 ${departmentName(department, { short: true })} — 22 periods/week`,
        sectionIds: target,
        periods: 22,
      };
    }, null),
  parseSmartFilter: (text) => mockRequest(() => parse(text), { query: {}, summary: "" }),
  chat: (messages) =>
    mockRequest(
      () => ({ id: `ai-${Date.now()}`, role: "assistant" as const, text: reply(messages), at: new Date().toISOString() }),
      { id: `ai-${Date.now()}`, role: "assistant" as const, text: "", at: new Date().toISOString() },
    ),
  getAttendanceInsights: () => mockRequest(() => (sectionLimit("attendance") ? [] : studentAttendanceInsights()), []),
  getFollowUpSuggestions: () => mockRequest(() => (sectionLimit("attendance") ? [] : followUpSuggestions()), []),
  checkLeaveRequest: (request) => mockRequest(() => leaveCheck(request), { ok: true, text: "" }),
  parseReportQuery: (text) => mockRequest(() => parseReport(text), { config: {}, summary: "" }),
  getRulesRecommendation: () => mockRequest(rulesRecommendation, null),
  getRegisterSuggestion: (sectionId) => mockRequest(() => registerSuggestion(sectionId), null),
  getTimetableSuggestions: (scope) => mockRequest(() => timetableSuggestions(scope), []),
  explainConflict: (conflict) => mockRequest(() => explainConflict(conflict), { text: conflict.message, fix: null }),
  smartAdjustBellSchedule: (scheduleId) => mockRequest(() => smartAdjustBell(scheduleId), null),
  checkRulesFeasibility: (rules) => mockRequest(() => rulesFeasibility(rules), null),
  getExamSummary: () => mockRequest(() => (sectionLimit("exams") ? [] : examSummary()), [], QUICK_DELAY),
  reviewPaper: (paperId) => mockRequest(() => reviewPaper(paperId), [], QUICK_DELAY),
  explainMarksFlags: (examId) => mockRequest(() => explainMarksFlags(examId), null, QUICK_DELAY),
  suggestClassTestTopic: (topic, recent) => mockRequest(() => suggestClassTestTopic(topic, recent), null, QUICK_DELAY),
  draftRemark: (result, name) => mockRequest(() => draftRemarkText(result, name), "", QUICK_DELAY),
  checkGrading: (problems) => mockRequest(() => checkGrading(problems), { id: "grading", icon: "trophy", text: "" }, QUICK_DELAY),
  getFinanceInsights: () => mockRequest(financeInsights, [], QUICK_DELAY),
  draftNotice: (idea) => mockRequest(() => draftNoticeText(idea), { title: "", body: "" }, QUICK_DELAY),
  rewrite: (text, mode) => mockRequest(() => rewriteText(text, mode), text, QUICK_DELAY),
  toSms: (text) => mockRequest(() => smsText(text), text, QUICK_DELAY),
  translate: (text, to) => mockRequest(() => translateText(text, to), text, QUICK_DELAY),
  summarizeMessage: (text) => mockRequest(() => summarize(text), "", QUICK_DELAY),
  suggestReply: (c) => mockRequest(() => replyFor(c), "", QUICK_DELAY),
  detectUrgency: (text) => mockRequest(() => urgency(text), { urgent: false, tone: "calm", reason: null }, QUICK_DELAY),
  summarizeSurvey: (input) => mockRequest(() => surveySummary(input), { text: "", praise: [], concerns: [], action: null }, QUICK_DELAY),
  suggestBestTime: (history) => mockRequest(() => bestTime(history), { label: "", time: "18:30", rate: 0 }, QUICK_DELAY),
  detectEventConflicts: (events) => mockRequest(() => eventConflicts(events), [], QUICK_DELAY),
  draftMeetingAgenda: (facts) => mockRequest(() => meetingAgenda(facts), []),
  meetingBrief: (facts) => mockRequest(() => meetingBriefText(facts), { text: "", talkingPoints: [], askParent: [] }),
  tidyMeetingNotes: (text) => mockRequest(() => tidyNotes(text), text),
  extractActionItems: (text) => mockRequest(() => actionItemsFrom(text), []),
  summarizeMeeting: (input) => mockRequest(() => meetingSummary(input), { en: "", ne: "" }),
};

/** Which AI feature each call belongs to (Platform Settings → AI); anything else counts as "insights". */
const FEATURE_OF: Partial<Record<keyof AiService, AiFeatureId>> = {
  draftMeetingAgenda: "meeting-briefs",
  meetingBrief: "meeting-briefs",
  tidyMeetingNotes: "meeting-briefs",
  extractActionItems: "meeting-briefs",
  summarizeMeeting: "meeting-briefs",
  parseReportQuery: "report-summaries",
  getExamSummary: "report-summaries",
  reviewPaper: "paper-review",
  explainMarksFlags: "paper-review",
  checkGrading: "paper-review",
  suggestClassTestTopic: "paper-review",
  draftRemark: "remarks",
  translate: "translation",
  rewrite: "translation",
  toSms: "translation",
  draftNotice: "translation",
  summarizeMessage: "translation",
  suggestReply: "translation",
  getTimetableSuggestions: "timetable",
  explainConflict: "timetable",
  smartAdjustBellSchedule: "timetable",
  checkRulesFeasibility: "timetable",
  chat: "assistant",
  parseSmartFilter: "smart-search",
  summarizeSurvey: "feedback-summary",
};

/** Every call first checks the feature is on here; when it isn't, the call fails with the plain reason. */
function guarded(service: AiService): AiService {
  const out = {} as Record<string, unknown>;
  for (const [name, fn] of Object.entries(service) as [keyof AiService, (...args: unknown[]) => Promise<unknown>][]) {
    out[name] = (...args: unknown[]) => {
      try {
        assertAI(FEATURE_OF[name] ?? "insights");
      } catch (e) {
        return Promise.reject(e);
      }
      return fn(...args);
    };
  }
  return out as unknown as AiService;
}

export const aiService: AiService = guarded(mockAi);
