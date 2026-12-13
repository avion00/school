/**
 * Communication seed: November–December 2025 ("today" is 26 Nov 2025, the
 * same day as the finance module). People come from the existing stores
 * (attendance roster, teachers, finance dues); this file holds the content:
 * notices, campaigns, automations, templates, events, holidays,
 * conversations and surveys. Large lists (recipients, responses) are generated
 * from seeds in the store, so figures are computed, never typed in.
 */
import { principalContactId, seedProfile } from "@/mocks/schools";
import { bsRangeLabel } from "@/lib/communication/bs";
import { FINANCE_TODAY } from "@/mocks/finance";
import type {
  AudienceRule,
  Automation,
  Channel,
  CalendarEvent,
  ConversationTag,
  EventCategory,
  Holiday,
  HolidayType,
  MessageKind,
  NoticeCategory,
  NoticeStatus,
  SourceModule,
  Survey,
  SurveyQuestion,
  Template,
} from "@/types/communication";

export const COMM_TODAY = FINANCE_TODAY; // "2025-11-26"
/** The demo morning starts here; the communication clock runs on from it. */
export const COMM_START_TIME = "10:30:00";
export const COMM_MONTH = COMM_TODAY.slice(0, 7);
/** The principal as a message recipient. */
export const PRINCIPAL = {
  get id() { return principalContactId(); },
  get name() { return seedProfile().principal.name; },
  get email() { return seedProfile().principal.email; },
};
export const SMS_CREDITS_START = 18_450;
/** Last month's figures (no per-message records before November). */
export const PRIOR_MONTH = { messages: 13_890, readRate: 83, deliveryRate: 98.2 };
export const TRANSPORT_ROUTES = ["Route 1", "Route 2", "Route 3", "Route 4", "Route 5", "Route 6"];

/* ── Quick audiences (Compose pills) ──────────────────────────────────── */

export const QUICK_AUDIENCES: { id: string; label: string; rules: AudienceRule[] }[] = [
  { id: "all-parents", label: "All Parents", rules: [{ kind: "role", role: "parents" }] },
  { id: "all-teachers", label: "All Teachers", rules: [{ kind: "role", role: "teachers" }] },
  { id: "all-students", label: "All Students", rules: [{ kind: "role", role: "students" }] },
  { id: "dues", label: "Parents with fee dues", rules: [{ kind: "has-dues" }] },
  { id: "absent", label: "Absent today's parents", rules: [{ kind: "absent-today" }] },
];

const classes = (role: "parents" | "students", from: number, to: number): AudienceRule[] =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ kind: "class" as const, role, grade: from + i }));

/* ── Templates (shared with Attendance › Alerts) ──────────────────────── */

const T = (id: string, name: string, source: SourceModule, channel: Template["channel"], en: string, ne: string | null, icon: Template["icon"]): Template => ({
  id,
  name,
  source,
  channel,
  body: ne ? { en, ne } : { en },
  variables: [...new Set([...en.matchAll(/\{([a-z_]+)\}/g)].map((m) => m[1]))],
  icon,
  updatedAt: "2025-11-10T10:00:00",
});

export const SEED_TEMPLATES: Template[] = [
  T("tpl-absent", "Absence alert", "attendance", "any",
    "Dear Parent, {student_name} from Class {class} was absent on {date}. Please send a message if this was expected. — {school_name}",
    "आदरणीय अभिभावक, कक्षा {class} का {student_name} {date} मा अनुपस्थित थिए। अपेक्षित भए कृपया सन्देश पठाउनुहोस्। — {school_name}", "absence"),
  T("tpl-late", "Late arrival", "attendance", "app",
    "{student_name} arrived late today at {time}. Please help them reach school by 9:00 AM.",
    "{student_name} आज {time} मा ढिलो आइपुगे। कृपया बिहान ९:०० बजेभित्र विद्यालय पुर्‍याउनुहोस्।", "absence"),
  T("tpl-streak", "Absent 3+ days", "attendance", "sms",
    "{student_name} ({class}) has been absent for 3 days in a row. Please contact the class teacher, {teacher_name}.",
    "{student_name} ({class}) लगातार ३ दिन अनुपस्थित छन्। कृपया कक्षा शिक्षक {teacher_name} लाई सम्पर्क गर्नुहोस्।", "absence"),
  T("tpl-weekly", "Weekly attendance summary", "attendance", "email",
    "This week {student_name} attended school on {amount} days. Thank you for your support. — {school_name}", null, "general"),
  T("tpl-fee", "Fee reminder", "finance", "sms",
    "Dear Parent, Fee of Rs. {amount} is due on {due_date}. Please pay at the earliest to avoid a late fee. — {school_name}",
    "आदरणीय अभिभावक, रु. {amount} शुल्क {due_date} सम्म तिर्नुपर्नेछ। ढिलो शुल्कबाट बच्न चाँडै भुक्तानी गर्नुहोस्।", "fee"),
  T("tpl-receipt", "Payment receipt", "finance", "app",
    "Payment of Rs. {amount} received for {student_name}. Thank you! — {school_name}",
    "{student_name} को रु. {amount} भुक्तानी प्राप्त भयो। धन्यवाद! — {school_name}", "fee"),
  T("tpl-event", "Event invite", "calendar", "any",
    "You are invited to {event_name} on {date} at {time}. Please RSVP in the app.",
    "तपाईंलाई {date} {time} मा हुने {event_name} मा निमन्त्रणा छ। कृपया एपमा जवाफ दिनुहोस्।", "event"),
  T("tpl-emergency", "Emergency closure", "communication", "any",
    "Due to heavy rain, school will remain closed on {date}. Stay safe. — {school_name}",
    "भारी वर्षाका कारण {date} मा विद्यालय बन्द रहनेछ। सुरक्षित रहनुहोस्। — {school_name}", "emergency"),
  T("tpl-results", "Results published", "exams", "app",
    "{exam_name} results for {student_name} are out. Open the app to see the report card.",
    "{student_name} को {exam_name} नतिजा प्रकाशित भयो। रिपोर्ट कार्ड हेर्न एप खोल्नुहोस्।", "result"),
  T("tpl-birthday", "Birthday wish", "students", "app",
    "Happy birthday, {student_name}! Everyone at {school_name} wishes you a wonderful year ahead. 🎂", null, "birthday"),
  T("tpl-timetable", "Timetable changed", "timetable", "app",
    "The timetable for Class {class} changed from {date}. Open the app to see the new periods.", null, "general"),
  T("tpl-welcome", "Welcome (new admission)", "admissions", "app",
    "Welcome to {school_name}, {parent_name}! Download the parent app: {link}", null, "general"),
];

/* ── Automations (one store; Attendance › Alerts shows the attendance ones) ── */

const A = (a: Omit<Automation, "sentThisMonth" | "lastRun" | "builtIn" | "language" | "quietHours" | "schoolDaysOnly" | "threshold" | "time"> & Partial<Automation>): Automation => ({
  threshold: null,
  time: null,
  schoolDaysOnly: true,
  language: "per-parent",
  quietHours: true,
  sentThisMonth: null,
  lastRun: null,
  builtIn: true,
  ...a,
});

export const SEED_AUTOMATIONS: Automation[] = [
  A({ id: "auto-absent", name: "Student absent", source: "attendance", trigger: "student-absent", triggerDetail: "Time: 9:20 AM", time: "09:20", action: "notify-parent", actionLabel: "Message parents at 9:20 AM", audienceLabel: "Parents of the absent student", channels: ["app", "sms"], templateId: "tpl-absent", enabled: true, moduleKey: "notifyParents" }),
  A({ id: "auto-teacher-alert", name: "Absent 3+ days", source: "attendance", trigger: "absent-days", triggerDetail: "Absent 3 days in a row", threshold: 3, action: "notify-teacher", actionLabel: "Alert the class teacher", audienceLabel: "Class teacher", channels: ["app"], templateId: "tpl-streak", enabled: true, moduleKey: "alertClassTeacher" }),
  A({ id: "auto-escalate", name: "Attendance below 70%", source: "attendance", trigger: "below-pct", triggerDetail: "Term attendance below 70%", threshold: 70, action: "notify-principal", actionLabel: "Escalate to the principal", audienceLabel: "Principal", channels: ["app"], templateId: null, enabled: false, moduleKey: "escalateToPrincipal" }),
  A({ id: "auto-weekly", name: "Weekly attendance summary", source: "attendance", trigger: "student-absent", triggerDetail: "Every Friday, 4:00 PM", time: "16:00", action: "weekly-summary", actionLabel: "Email a weekly summary", audienceLabel: "All parents", channels: ["email"], templateId: "tpl-weekly", enabled: true, moduleKey: "weeklySummary" }),
  A({ id: "auto-fee", name: "Fee due in 3 days", source: "finance", trigger: "fee-due", triggerDetail: "3 days before the due date", threshold: 3, time: "08:00", action: "notify-parent", actionLabel: "Reminder to parents", audienceLabel: "Parents with fees due", channels: ["sms"], templateId: "tpl-fee", enabled: true }),
  A({ id: "auto-results", name: "Results published", source: "exams", trigger: "results-published", triggerDetail: "When an exam's results are published", action: "notify-audience", actionLabel: "Notify parents & students", audienceLabel: "Parents and students of the exam's classes", channels: ["app"], templateId: "tpl-results", enabled: true, schoolDaysOnly: false }),
  A({ id: "auto-routine", name: "Exam routine published", source: "exams", trigger: "routine-published", triggerDetail: "When an exam routine is published", action: "notify-audience", actionLabel: "Notify parents & students", audienceLabel: "The exam's classes", channels: ["app"], templateId: null, enabled: true, schoolDaysOnly: false }),
  A({ id: "auto-timetable", name: "Timetable changed", source: "timetable", trigger: "timetable-changed", triggerDetail: "When a timetable version is published or a day is adjusted", action: "notify-audience", actionLabel: "Notify affected teachers & classes", audienceLabel: "Affected teachers and classes", channels: ["app"], templateId: "tpl-timetable", enabled: true }),
  A({ id: "auto-event", name: "Event in 1 day", source: "calendar", trigger: "event-upcoming", triggerDetail: "1 day before, 9:00 AM", threshold: 1, time: "09:00", action: "notify-audience", actionLabel: "Reminder to invited audience", audienceLabel: "The event's audience", channels: ["app", "sms"], templateId: "tpl-event", enabled: true }),
  A({ id: "auto-birthday", name: "Student birthday", source: "students", trigger: "student-birthday", triggerDetail: "On the birthday, 11:00 AM", time: "11:00", action: "notify-parent", actionLabel: "Wish from school", audienceLabel: "The student's parents", channels: ["app"], templateId: "tpl-birthday", enabled: true, schoolDaysOnly: false }),
  A({ id: "auto-fallback", name: "App message unread 2 hrs", source: "communication", trigger: "app-unread", triggerDetail: "App message unread after 2 hours", threshold: 2, action: "sms-fallback", actionLabel: "SMS fallback", audienceLabel: "Parents who haven't opened it", channels: ["sms"], templateId: null, enabled: true, schoolDaysOnly: false }),
  A({ id: "auto-holiday", name: "Holiday added", source: "calendar", trigger: "holiday-added", triggerDetail: "7 days before a holiday", threshold: 7, time: "10:00", action: "notify-audience", actionLabel: "Notify everyone", audienceLabel: "All parents, students and teachers", channels: ["app"], templateId: null, enabled: true }),
  A({ id: "auto-admission", name: "New admission", source: "admissions", trigger: "new-admission", triggerDetail: "When a student is admitted", action: "notify-parent", actionLabel: "Welcome message + app download link", audienceLabel: "The new family", channels: ["app"], templateId: "tpl-welcome", enabled: false, schoolDaysOnly: false }),
];

/* ── Holidays 2025–26 (BS 2082) ───────────────────────────────────────── */

const H = (id: string, name: string, type: HolidayType, from: string, to = from, extra: Partial<Holiday> = {}): Holiday => ({
  id, name, type, from, to, bsLabel: bsRangeLabel(from, to), appliesTo: "all", notified: from <= "2025-12-03", ...extra,
});

export const SEED_HOLIDAYS: Holiday[] = [
  H("hol-buddha", "Buddha Jayanti", "public", "2025-05-12"),
  H("hol-republic", "Ganatantra Diwas", "public", "2025-05-29"),
  H("hol-summer", "Summer Vacation", "school-break", "2025-06-15", "2025-07-04"),
  H("hol-janai", "Janai Purnima", "festival", "2025-08-09"),
  H("hol-closure-aug", "Closed: heavy rain", "closure", "2025-08-12", "2025-08-12", { closureReason: "weather" }),
  H("hol-janmashtami", "Krishna Janmashtami", "festival", "2025-08-16"),
  H("hol-teej", "Haritalika Teej", "festival", "2025-08-26", "2025-08-26", { appliesTo: "all" }),
  H("hol-constitution", "Constitution Day", "public", "2025-09-19"),
  H("hol-dashain", "Dashain Vacation", "school-break", "2025-09-28", "2025-10-06"),
  H("hol-tihar", "Tihar Vacation", "school-break", "2025-10-19", "2025-10-23"),
  H("hol-chhath", "Chhath Parva", "festival", "2025-10-27"),
  H("hol-closure-nov", "Closed: heavy rain", "closure", "2025-11-13", "2025-11-13", { closureReason: "weather" }),
  H("hol-winter", "Winter Break", "school-break", "2025-12-20", "2026-01-04"),
  H("hol-christmas", "Christmas", "public", "2025-12-25"),
  H("hol-lhosar", "Tamu Lhosar", "festival", "2025-12-30"),
  H("hol-prithvi", "Prithvi Jayanti", "public", "2026-01-11"),
  H("hol-maghe", "Maghe Sankranti", "festival", "2026-01-15"),
  H("hol-saraswati", "Saraswati Puja", "festival", "2026-01-23"),
  H("hol-martyrs", "Martyrs' Day", "public", "2026-01-30"),
  H("hol-shivaratri", "Maha Shivaratri", "festival", "2026-02-15"),
  H("hol-democracy", "Prajatantra Diwas", "public", "2026-02-19"),
  H("hol-holi", "Holi (Fagu Purnima)", "festival", "2026-03-03"),
  H("hol-ram-navami", "Ram Navami", "festival", "2026-03-27"),
];

/* ── Calendar events ──────────────────────────────────────────────────── */

export interface EventSeed {
  id: string;
  title: string;
  category: EventCategory;
  start: string;
  end?: string;
  startTime?: string;
  endTime?: string;
  location: string;
  description: string;
  rules: AudienceRule[];
  audienceLabel: string;
  organiser: string;
  rsvp?: boolean;
  consent?: boolean;
  expected?: number;
  schedule?: { time: string; title: string; muted?: boolean }[];
  checklist?: { label: string; done: boolean; assignee?: string }[];
  volunteers?: number;
  effects?: CalendarEvent["effects"];
}

export const SEED_EVENTS: EventSeed[] = [
  { id: "ev-workshop", title: "Teacher Training Workshop", category: "meeting", start: "2025-11-15", startTime: "10:00", endTime: "15:00", location: "Conference Room", description: "Activity-based learning workshop for all teachers.", rules: [{ kind: "role", role: "teachers" }], audienceLabel: "All teachers", organiser: "Dr. Ramesh Sharma" },
  { id: "ev-quiz", title: "Inter-school Quiz", category: "academic", start: "2025-11-21", startTime: "11:00", endTime: "14:00", location: "Main Hall", description: "Quiz contest with five schools of the valley.", rules: classes("students", 8, 10), audienceLabel: "Classes 8–10", organiser: "Anita Karki" },
  { id: "ev-ptm", title: "Parent-Teacher Meeting", category: "meeting", start: "2025-11-28", startTime: "14:00", endTime: "16:30", location: "School Auditorium", description: "Term 2 progress meeting with class teachers.", rules: classes("parents", 6, 8), audienceLabel: "Classes 6–8 parents", organiser: "Dr. Ramesh Sharma", rsvp: true, effects: { attendance: "event-day" } },
  { id: "ev-staff", title: "Staff Meeting", category: "meeting", start: "2025-12-01", startTime: "15:45", endTime: "16:45", location: "Conference Room", description: "Second Terminal Exam duties and invigilation.", rules: [{ kind: "role", role: "teachers" }], audienceLabel: "All teachers", organiser: "Dr. Ramesh Sharma" },
  { id: "ev-science", title: "Science Exhibition", category: "cultural", start: "2025-12-05", startTime: "10:00", endTime: "15:00", location: "Main Hall", description: "Student projects in science and technology. Parents are welcome after 1 PM.", rules: [{ kind: "role", role: "students" }], audienceLabel: "All students", organiser: "Bikash Rai", expected: 120, effects: { timetable: { scheduleId: "bell-event", slotIds: ["p6", "p7", "p8"], grades: [9, 10] } } },
  { id: "ev-exam", title: "Second Terminal Exam", category: "exams", start: "2025-12-08", end: "2025-12-18", startTime: "10:00", endTime: "13:00", location: "Exam halls", description: "Second Terminal Examination 2082 for Classes 1–10.", rules: [{ kind: "role", role: "students" }, { kind: "role", role: "parents" }], audienceLabel: "All classes", organiser: "Exam Committee", effects: { timetable: { scheduleId: "bell-exam", slotIds: [], grades: [] } } },
  { id: "ev-football", title: "Inter-house Football", category: "sports", start: "2025-12-12", startTime: "13:30", endTime: "16:00", location: "School Ground", description: "Final of the inter-house football tournament.", rules: classes("students", 6, 10), audienceLabel: "Classes 6–10", organiser: "Bikash Rai" },
  {
    id: "ev-sports", title: "Annual Sports Day", category: "sports", start: "2025-12-12", startTime: "09:00", endTime: "15:30", location: "School Ground",
    description: "Races, relays, tug of war and the prize distribution. Parents are invited.",
    rules: [{ kind: "role", role: "students" }, { kind: "role", role: "parents" }], audienceLabel: "All students · Parents invited", organiser: "Bikash Rai", rsvp: true, consent: true, volunteers: 14,
    schedule: [
      { time: "09:00", title: "March Past" },
      { time: "09:30", title: "Races Class 1–5" },
      { time: "11:00", title: "Relay" },
      { time: "13:00", title: "Lunch", muted: true },
      { time: "14:00", title: "Tug of war" },
      { time: "15:00", title: "Prize Distribution" },
    ],
    checklist: [
      { label: "Book first-aid team", done: true, assignee: "Anita Karki" },
      { label: "Arrange sound system", done: false, assignee: "Rohan Thapa" },
      { label: "Prepare medals (120)", done: false, assignee: "Bikash Rai" },
    ],
    effects: { timetable: { scheduleId: "bell-event", slotIds: ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8"], grades: [] }, attendance: "event-day", transport: "Extra bus at 3:45 PM" },
  },
  { id: "ev-results", title: "Results Day", category: "academic", start: "2025-12-19", startTime: "10:00", endTime: "13:00", location: "Classrooms", description: "Report cards handed over to parents.", rules: [{ kind: "role", role: "parents" }], audienceLabel: "All parents", organiser: "Exam Committee", rsvp: true },
  { id: "ev-saraswati", title: "Saraswati Puja Celebration", category: "cultural", start: "2026-01-22", startTime: "09:30", endTime: "12:00", location: "School Courtyard", description: "Puja and cultural programme before the holiday.", rules: [{ kind: "role", role: "students" }], audienceLabel: "All students", organiser: "Anita Karki" },
  { id: "ev-annual", title: "Annual Day", category: "cultural", start: "2026-02-06", startTime: "11:00", endTime: "16:00", location: "School Auditorium", description: "Annual function with performances and prizes.", rules: [{ kind: "role", role: "students" }, { kind: "role", role: "parents" }], audienceLabel: "Everyone", organiser: "Dr. Ramesh Sharma", rsvp: true },
  { id: "ev-final", title: "Final Exams Begin", category: "exams", start: "2026-03-08", end: "2026-03-20", location: "Exam halls", description: "Final Examination 2082.", rules: classes("students", 1, 10), audienceLabel: "All classes", organiser: "Exam Committee" },
];

/* ── Notices ──────────────────────────────────────────────────────────── */

export interface NoticeSeed {
  id: string;
  title: string;
  body: string;
  bodyNe?: string;
  category: NoticeCategory;
  status: NoticeStatus;
  rules: AudienceRule[];
  audienceLabel: string;
  channels: Channel[];
  publishAt: string;
  expiresAt?: string;
  author: string;
  pinned?: boolean;
  attachment?: { name: string; size: number };
  requireAck?: boolean;
  rsvp?: boolean;
  eventId?: string;
  fallback?: boolean;
}

const ALL: AudienceRule[] = [{ kind: "role", role: "parents" }, { kind: "role", role: "students" }];

export const SEED_NOTICES: NoticeSeed[] = [
  {
    id: "nt-routine", title: "Second Terminal Exam Routine Published", category: "academic", status: "published", pinned: true,
    body: "Dear Students and Parents,\n\nThe second terminal exam routine for Classes 6–10 has been published. Please check the attached file for the detailed schedule.",
    bodyNe: "प्रिय विद्यार्थी तथा अभिभावकहरू,\n\nकक्षा ६–१० को दोस्रो त्रैमासिक परीक्षा तालिका प्रकाशित भएको छ। विस्तृत तालिकाका लागि संलग्न फाइल हेर्नुहोस्।",
    rules: [...classes("parents", 6, 10), ...classes("students", 6, 10)], audienceLabel: "Classes 6–10 · Parents & Students", channels: ["app", "sms"], publishAt: "2025-11-24T10:00:00", expiresAt: "2025-12-18T23:59:00",
    author: PRINCIPAL.name, attachment: { name: "exam_routine.pdf", size: 245_000 }, requireAck: true, fallback: true,
  },
  {
    id: "nt-ptm", title: "Parent-Teacher Meeting — 28 Nov", category: "event", status: "published", eventId: "ev-ptm", rsvp: true,
    body: "Dear Parents,\n\nWe are pleased to invite you to the Parent-Teacher Meeting on Friday, 28 November at 2:00 PM in the school auditorium.",
    rules: classes("parents", 6, 8), audienceLabel: "Classes 6–8 Parents", channels: ["app", "sms"], publishAt: "2025-11-23T09:00:00", expiresAt: "2025-11-28T18:00:00", author: "Admin", fallback: true,
  },
  { id: "nt-admit", title: "Admit Cards Ready for Classes 9–10", category: "academic", status: "published", body: "Admit cards for the Second Terminal Exam are ready. Collect them from the class teacher after clearing the Mangsir fee.", rules: classes("parents", 9, 10), audienceLabel: "Classes 9–10 Parents", channels: ["app"], publishAt: "2025-11-26T08:20:00", expiresAt: "2025-12-08T23:59:00", author: "Exam Committee", fallback: true },
  { id: "nt-uniform", title: "Winter Uniform from 1 December", category: "general", status: "published", body: "From Monday, 1 December, students should come in the winter uniform: navy blazer, sweater and full pants or tights.", rules: [{ kind: "role", role: "parents" }], audienceLabel: "All parents", channels: ["app"], publishAt: "2025-11-21T09:00:00", expiresAt: "2025-12-10T23:59:00", author: "Admin" },
  { id: "nt-guidelines", title: "Exam Guidelines — Second Terminal", category: "academic", status: "published", body: "Please read the exam guidelines: reach school by 9:30 AM, carry your admit card and use a blue or black pen.", rules: [{ kind: "class", role: "parents", grade: 8 }], audienceLabel: "Class 8", channels: ["app"], publishAt: "2025-11-15T11:00:00", author: "Exam Committee", requireAck: true },
  { id: "nt-science", title: "Science Exhibition: Projects Due 3 Dec", category: "academic", status: "published", eventId: "ev-science", body: "Classes 9 and 10 must submit their exhibition projects to their science teacher by Wednesday, 3 December.", rules: classes("students", 9, 10), audienceLabel: "Classes 9–10 Students", channels: ["app"], publishAt: "2025-11-20T12:00:00", author: "Bikash Rai" },
  { id: "nt-football", title: "Inter-house Football Trials", category: "event", status: "published", eventId: "ev-football", body: "Trials for the inter-house football teams are on Sunday after school at the ground.", rules: classes("students", 8, 10), audienceLabel: "Classes 8–10 Students", channels: ["app"], publishAt: "2025-11-19T13:00:00", author: "Bikash Rai" },
  { id: "nt-fees", title: "Fee Payment Reminder — Mangsir", category: "fees", status: "published", body: "Mangsir fees are due by 30 November. Pay online through eSewa or Khalti, or at the school counter.", rules: [{ kind: "has-dues" }], audienceLabel: "Parents with fee dues", channels: ["app", "sms"], publishAt: "2025-11-17T08:00:00", expiresAt: "2025-11-30T23:59:00", author: "Accounts" },
  { id: "nt-sports-reg", title: "Annual Sports Day Registration Open", category: "event", status: "published", eventId: "ev-sports", body: "Register for Annual Sports Day events with your class teacher by 5 December.", rules: classes("students", 6, 10), audienceLabel: "Classes 6–10 Students", channels: ["app"], publishAt: "2025-11-12T10:00:00", author: "Bikash Rai" },
  { id: "nt-bus", title: "Route 3 Bus Timing Change", category: "general", status: "published", body: "From 17 November the Route 3 bus leaves the school at 3:45 PM instead of 3:30 PM.", rules: [{ kind: "transport", route: "Route 3" }], audienceLabel: "Transport · Route 3", channels: ["app", "sms"], publishAt: "2025-11-14T15:00:00", author: "Transport Desk" },
  { id: "nt-library", title: "Library Week", category: "general", status: "published", body: "Library Week runs from 10 to 14 November with a book fair and reading hour.", rules: classes("students", 4, 6), audienceLabel: "Classes 4–6 Students", channels: ["app"], publishAt: "2025-11-09T09:00:00", author: "Library" },
  { id: "nt-health", title: "Health Check-up Camp", category: "general", status: "published", body: "A free dental and eye check-up camp is on Thursday, 6 November for all students.", rules: classes("parents", 1, 3), audienceLabel: "Classes 1–3 Parents", channels: ["app"], publishAt: "2025-11-04T09:30:00", author: "Admin" },
  { id: "nt-picnic", title: "Class 5 Picnic Consent", category: "event", status: "published", body: "Class 5 picnic to Godawari on 30 November. Please give consent in the app by 25 November.", rules: [{ kind: "class", role: "parents", grade: 5 }], audienceLabel: "Class 5 Parents", channels: ["app", "sms"], publishAt: "2025-11-05T10:00:00", author: "Class Teacher 5", requireAck: true },
  { id: "nt-scholarship", title: "Scholarship Applications Open", category: "academic", status: "published", body: "Merit and need-based scholarship forms for 2083 are available at the office until 15 December.", rules: classes("parents", 8, 9), audienceLabel: "Classes 8–9 Parents", channels: ["app", "email"], publishAt: "2025-11-03T10:00:00", author: "Admin" },
  { id: "nt-staff", title: "Staff Meeting on 1 December", category: "general", status: "published", body: "All teachers: staff meeting on Monday, 1 December at 3:45 PM in the conference room.", rules: [{ kind: "role", role: "teachers" }], audienceLabel: "All teachers", channels: ["app", "email"], publishAt: "2025-11-25T16:00:00", author: PRINCIPAL.name },
  { id: "nt-quiz", title: "Inter-school Quiz Team Selected", category: "academic", status: "published", body: "Congratulations to the quiz team. The contest is on 21 November in the main hall.", rules: classes("students", 8, 10), audienceLabel: "Classes 8–10", channels: ["app"], publishAt: "2025-11-16T12:00:00", author: "Anita Karki" },
  { id: "nt-unit", title: "Unit Test Results Published", category: "academic", status: "published", body: "Unit test results for Classes 6–10 are in the app.", rules: classes("parents", 6, 10), audienceLabel: "Classes 6–10 Parents", channels: ["app"], publishAt: "2025-11-02T14:00:00", author: "Exam Committee" },
  { id: "nt-ct-8a", title: "Lab coats on Wednesday", category: "academic", status: "published", body: "Great effort in the science project! Remember to bring your lab coat on Wednesday for the practical.", rules: [{ kind: "section", role: "students", sectionId: "c8-A" }], audienceLabel: "Class 8A Students", channels: ["app"], publishAt: "2025-11-26T08:10:00", author: "Class Teacher 8A" },
  { id: "nt-canteen", title: "Canteen Menu for December", category: "general", status: "published", body: "The December canteen menu adds a fruit bowl and khichadi on Wednesdays.", rules: classes("students", 8, 10), audienceLabel: "Classes 8–10 Students", channels: ["app"], publishAt: "2025-11-25T12:00:00", author: "Admin" },
  { id: "nt-sweater", title: "Lost & Found: Sweaters", category: "general", status: "published", body: "Several sweaters are at the reception. Please collect them by Friday.", rules: classes("students", 4, 6), audienceLabel: "Classes 4–6 Students", channels: ["app"], publishAt: "2025-11-18T12:00:00", author: "Reception" },
  { id: "nt-art", title: "Art Competition Winners", category: "event", status: "published", body: "The winners of the inter-class art competition are on the notice board in the hall.", rules: classes("students", 7, 8), audienceLabel: "Classes 7–8 Students", channels: ["app"], publishAt: "2025-11-11T11:00:00", author: "Art Department" },
  { id: "nt-vaccine", title: "Typhoid Vaccination for Class 1–3", category: "general", status: "published", body: "A government typhoid vaccination drive for Classes 1–3 is on 2 December. Consent forms are in the app.", rules: classes("parents", 1, 3), audienceLabel: "Classes 1–3 Parents", channels: ["app", "sms"], publishAt: "2025-11-22T10:00:00", author: "Admin", requireAck: true },
  { id: "nt-debate", title: "English Debate Club Starts", category: "academic", status: "published", body: "Debate club meets every Thursday after school, Classes 7–10.", rules: classes("students", 9, 10), audienceLabel: "Classes 9–10", channels: ["app"], publishAt: "2025-11-07T13:00:00", author: "English Department" },
  { id: "nt-traffic", title: "Pick-up Gate Change", category: "general", status: "published", body: "From 10 November, afternoon pick-up for Classes 1–5 is at the east gate.", rules: classes("parents", 1, 5), audienceLabel: "Classes 1–5 Parents", channels: ["app"], publishAt: "2025-11-08T09:00:00", author: "Admin" },
  { id: "nt-club", title: "Eco Club Tree Planting", category: "event", status: "published", body: "Eco club members plant trees on the school ground this Friday.", rules: classes("students", 6, 7), audienceLabel: "Classes 6–7", channels: ["app"], publishAt: "2025-11-06T12:00:00", author: "Eco Club" },
  { id: "nt-calendar", title: "Updated School Calendar 2082", category: "general", status: "published", body: "The updated school calendar with exams and holidays until Chaitra is in the app.", rules: classes("parents", 1, 3), audienceLabel: "Classes 1–3 Parents", channels: ["app"], publishAt: "2025-11-01T10:00:00", author: PRINCIPAL.name },
  // Scheduled
  { id: "nt-winter", title: "Winter Break Notice", category: "holiday", status: "scheduled", body: "School remains closed for the winter break from 20 December to 4 January. Classes resume on Monday, 5 January.", rules: [{ kind: "role", role: "parents" }, { kind: "role", role: "students" }], audienceLabel: "All", channels: ["app", "sms"], publishAt: "2025-12-15T09:00:00", author: "Admin" },
  { id: "nt-sports-rem", title: "Sports Day: What to Bring", category: "event", status: "scheduled", eventId: "ev-sports", body: "Sports Day is on 12 December. Students come in house T-shirts with water bottles and caps.", rules: [{ kind: "role", role: "parents" }], audienceLabel: "All parents", channels: ["app"], publishAt: "2025-12-09T09:00:00", author: "Bikash Rai" },
  { id: "nt-fee-poush", title: "Fee Reminder — Poush", category: "fees", status: "scheduled", body: "Poush fees are due by 30 December. Pay early to avoid the late fee.", rules: [{ kind: "has-dues" }], audienceLabel: "Parents with fee dues", channels: ["app", "sms"], publishAt: "2025-12-14T08:00:00", author: "Accounts" },
  { id: "nt-results-day", title: "Results Day on 19 December", category: "academic", status: "scheduled", eventId: "ev-results", body: "Report cards are handed over on Friday, 19 December from 10 AM to 1 PM.", rules: [{ kind: "role", role: "parents" }], audienceLabel: "All parents", channels: ["app", "sms"], publishAt: "2025-12-16T10:00:00", author: "Exam Committee" },
  { id: "nt-xmas", title: "Season's Greetings", category: "general", status: "scheduled", body: "Merry Christmas and happy holidays from all of us at Sunrise Academy.", rules: [{ kind: "role", role: "parents" }], audienceLabel: "All parents", channels: ["app"], publishAt: "2025-12-24T10:00:00", author: PRINCIPAL.name },
  // Drafts
  { id: "nt-draft-annual", title: "Annual Day Rehearsal Schedule", category: "event", status: "draft", body: "Rehearsals for Annual Day start in January. The schedule will be shared with participating students.", rules: [{ kind: "role", role: "students" }], audienceLabel: "All students", channels: ["app"], publishAt: "2025-11-26T09:00:00", author: "Admin" },
  { id: "nt-draft-canteen", title: "Canteen Prices Update", category: "general", status: "draft", body: "Following your feedback, canteen prices for snacks are reduced from 1 December.", rules: [{ kind: "role", role: "parents" }], audienceLabel: "All parents", channels: ["app"], publishAt: "2025-11-26T09:00:00", author: "Admin" },
  { id: "nt-draft-prithvi", title: "Holiday: Prithvi Jayanti", category: "holiday", status: "draft", body: "School is closed on Sunday, 11 January for Prithvi Jayanti.", rules: ALL, audienceLabel: "All", channels: ["app"], publishAt: "2026-01-04T09:00:00", author: "Admin" },
  // Expired
  { id: "nt-rain", title: "School closed tomorrow due to heavy rain", category: "emergency", status: "expired", body: "Due to heavy rain, school will remain closed tomorrow, 13 November. Stay safe.", rules: [{ kind: "role", role: "parents" }, { kind: "role", role: "teachers" }], audienceLabel: "All parents & teachers", channels: ["voice", "sms"], publishAt: "2025-11-12T18:30:00", expiresAt: "2025-11-13T23:59:00", author: PRINCIPAL.name },
  { id: "nt-chhath", title: "Chhath Parva Holiday", category: "holiday", status: "expired", body: "School is closed on 27 October for Chhath Parva.", rules: ALL, audienceLabel: "All", channels: ["app"], publishAt: "2025-10-20T10:00:00", expiresAt: "2025-10-27T23:59:00", author: "Admin" },
  { id: "nt-tihar", title: "Tihar Vacation", category: "holiday", status: "expired", body: "Tihar vacation from 19 to 23 October.", rules: ALL, audienceLabel: "All", channels: ["app", "sms"], publishAt: "2025-10-12T10:00:00", expiresAt: "2025-10-23T23:59:00", author: "Admin" },
  // Archived
  { id: "nt-admission", title: "Admissions Open 2082", category: "academic", status: "archived", body: "Admissions for 2082 are open for Nursery to Class 9.", rules: [{ kind: "role", role: "parents" }], audienceLabel: "All parents", channels: ["app"], publishAt: "2025-03-15T10:00:00", author: "Admin" },
  { id: "nt-dashain", title: "Dashain Vacation", category: "holiday", status: "archived", body: "Dashain vacation from 28 September to 6 October.", rules: ALL, audienceLabel: "All", channels: ["app", "sms"], publishAt: "2025-09-20T10:00:00", author: "Admin" },
];

/* ── Manual campaigns that aren't notices ─────────────────────────────── */

export interface CampaignSeed {
  id: string;
  kind: MessageKind;
  title: string;
  body: string;
  sms?: string;
  rules: AudienceRule[];
  audienceLabel: string;
  channels: Channel[];
  /** null → sending as the demo starts. */
  at: string | null;
  status: "sent" | "scheduled" | "draft" | "sending";
}

export const SEED_CAMPAIGNS: CampaignSeed[] = [
  { id: "cm-ptm-sms", kind: "reminder", title: "PTM Reminder — Friday 2 PM", body: "Reminder: Parent-Teacher Meeting on Friday, 28 Nov at 2:00 PM in the auditorium. Please RSVP in the app.", rules: classes("parents", 6, 8), audienceLabel: "Classes 6–8 Parents", channels: ["sms"], at: null, status: "sending" },
  { id: "cm-holiday-draft", kind: "notice", title: "Holiday Notice — Prithvi Jayanti", body: "School is closed on Sunday, 11 January for Prithvi Jayanti.", rules: [{ kind: "role", role: "parents" }], audienceLabel: "All", channels: ["email"], at: null, status: "draft" },
];

/* ── Conversations ────────────────────────────────────────────────────── */

export interface ConversationSeed {
  id: string;
  /** Preferred roster student (name in a section); the first in the section otherwise. */
  student: { sectionId: string; name?: string };
  tags: ConversationTag[];
  urgent?: boolean;
  upset?: boolean;
  assignClassTeacher?: boolean;
  resolved?: boolean;
  /** [from, minutes before now, text, read?] — oldest first. */
  thread: [("parent" | "staff"), number, string, boolean?][];
}

export const SEED_CONVERSATIONS: ConversationSeed[] = [
  {
    id: "cv-aarav", student: { sectionId: "c8-A", name: "Aarav Thapa" }, tags: ["fees", "parent-query"], assignClassTeacher: true,
    thread: [
      ["parent", 1450, "Hello, I noticed that Aarav's Math marks have dropped this term. Could you please let me know the reason? Also, can we schedule a meeting to discuss this?", true],
      ["staff", 1438, "Sure, we will check and get back to you with details. You can also meet the class teacher on Friday.", true],
      ["parent", 1435, "Thank you. Looking forward to the meeting.", true],
      ["parent", 6, "Math marks are lower than last term even after tuition. Also, is the Mangsir fee due date 30 Nov? I want to pay both months together and ask about Aarav's progress at the PTM.", false],
    ],
  },
  { id: "cv-rohan", student: { sectionId: "c6-B" }, tags: ["attendance"], thread: [["parent", 40, "Good morning. My son was absent yesterday due to fever. He will come from tomorrow.", false]] },
  { id: "cv-diya", student: { sectionId: "c9-B" }, tags: ["complaint"], urgent: true, upset: true, thread: [["parent", 1180, "I am very disappointed. My daughter was scolded in front of the class again. I am requesting a transfer of section immediately. Please call me today.", false]] },
  { id: "cv-sandeep", student: { sectionId: "c7-A" }, tags: ["exam"], thread: [["parent", 2210, "Exam schedule please? Sandeep lost the paper copy.", true], ["staff", 2190, "The routine is pinned on the notice board in the app. We have also sent it again by SMS.", true], ["parent", 2100, "Got it, thank you.", true]] },
  { id: "cv-ananya", student: { sectionId: "c5-C" }, tags: ["fees"], resolved: true, thread: [["parent", 2600, "Fee payment confirmation please. I paid through Khalti yesterday.", true], ["staff", 2580, "Received, thank you. The receipt is in the app.", true]] },
  { id: "cv-aayush", student: { sectionId: "c8-B" }, tags: ["sports"], thread: [["parent", 4300, "Sports day details? Which events can Class 8 students join?", true], ["staff", 4250, "Class 8 can join the relay, long jump and tug of war. Registration is with the class teacher until 5 Dec.", true]] },
  { id: "cv-science", student: { sectionId: "c8-B" }, tags: ["parent-query"], urgent: true, thread: [["parent", 75, "Please share the science notes for chapter 6. The exam starts on 8 December and my child missed two classes.", false]] },
  { id: "cv-bus", student: { sectionId: "c4-A" }, tags: ["transport"], thread: [["parent", 130, "The Route 3 bus was 25 minutes late again today. Is there a new timing?", false]] },
  { id: "cv-leave", student: { sectionId: "c3-B" }, tags: ["attendance"], thread: [["parent", 210, "We are travelling to Pokhara for a wedding from 1 to 3 December. Please grant leave for my daughter.", false]] },
  { id: "cv-uniform", student: { sectionId: "c2-A" }, tags: ["general"], thread: [["parent", 300, "Is the winter uniform compulsory from 1 December, or can they wear a plain sweater for now?", false]] },
  { id: "cv-hw", student: { sectionId: "c10-A" }, tags: ["exam"], thread: [["parent", 520, "Will there be extra classes for Class 10 before the exam?", false]] },
  { id: "cv-receipt", student: { sectionId: "c7-B" }, tags: ["fees"], thread: [["parent", 2900, "Fee receipt not received for October.", true], ["staff", 2870, "Sorry about that. We have sent it again to the app.", true]] },
  { id: "cv-transfer", student: { sectionId: "c6-A" }, tags: ["general"], resolved: true, thread: [["parent", 7000, "We need a character certificate for a scholarship application.", true], ["staff", 6900, "It's ready. Please collect it from the office.", true]] },
];

export const CANNED_PARENT_REPLIES = [
  "Thank you for the update.",
  "Okay, noted. Thank you!",
  "Can you please share more details?",
  "We will be there on time.",
];

/* ── Surveys ──────────────────────────────────────────────────────────── */

const Q = (id: string, type: SurveyQuestion["type"], text: string, options?: string[]): SurveyQuestion => ({ id, type, text, ...(options ? { options } : {}) });

export const SEED_SURVEYS: (Omit<Survey, "invited" | "responses" | "audience"> & { rules: AudienceRule[]; audienceLabel: string; targetRate: number })[] = [
  {
    id: "sv-parent", title: "Parent Satisfaction — Term 2", audienceKind: "parents", anonymous: false, status: "active", opensAt: "2025-11-10", closesAt: "2025-11-30", icon: "parents",
    rules: [{ kind: "role", role: "parents" }], audienceLabel: "All parents", targetRate: 0.65,
    questions: [
      Q("teaching", "rating", "Teaching Quality"),
      Q("communication", "rating", "Communication"),
      Q("safety", "rating", "Safety"),
      Q("facilities", "rating", "Facilities"),
      Q("fees", "rating", "Fees Value"),
      Q("comment", "text", "Anything else you'd like to tell us?"),
    ],
  },
  {
    id: "sv-bus", title: "School Bus Service Feedback", audienceKind: "transport", anonymous: false, status: "active", opensAt: "2025-11-15", closesAt: "2025-12-05", icon: "bus",
    rules: TRANSPORT_ROUTES.map((route) => ({ kind: "transport" as const, route })), audienceLabel: "Transport users", targetRate: 0.71,
    questions: [Q("punctual", "rating", "Punctuality"), Q("driver", "rating", "Driver behaviour"), Q("route", "choice", "Your route", TRANSPORT_ROUTES), Q("comment", "text", "Suggestions")],
  },
  {
    id: "sv-canteen", title: "Canteen Menu Poll", audienceKind: "students", anonymous: true, status: "active", opensAt: "2025-11-20", closesAt: "2025-12-10", icon: "food",
    rules: classes("students", 4, 10), audienceLabel: "Students · Classes 4–10", targetRate: 0.62,
    questions: [Q("taste", "rating", "Taste"), Q("choice", "choice", "Add to the menu", ["Fruit bowl", "Khichadi", "Chowmein", "Momo (veg)"]), Q("comment", "text", "Your suggestion")],
  },
  {
    id: "sv-teacher", title: "Teacher Wellbeing Check", audienceKind: "teachers", anonymous: true, status: "draft", opensAt: "2025-12-01", closesAt: "2025-12-12", icon: "teacher",
    rules: [{ kind: "role", role: "teachers" }], audienceLabel: "Teachers · anonymous", targetRate: 0,
    questions: [Q("workload", "rating", "Workload is manageable"), Q("support", "rating", "I feel supported"), Q("comment", "text", "What would help most?")],
  },
];

export const SURVEY_COMMENTS: { text: string; rating: number; sentiment: "positive" | "suggestion" | "concern" }[] = [
  { text: "Teachers are excellent! My child is very happy.", rating: 5, sentiment: "positive" },
  { text: "Please improve canteen food options.", rating: 4, sentiment: "suggestion" },
  { text: "Bus timing is sometimes late.", rating: 3, sentiment: "concern" },
  { text: "The app updates are very helpful, thank you.", rating: 5, sentiment: "positive" },
  { text: "Canteen snacks are too expensive for children.", rating: 3, sentiment: "concern" },
  { text: "More sports activities on Fridays would be great.", rating: 4, sentiment: "suggestion" },
  { text: "Route 3 bus came late three times this month.", rating: 2, sentiment: "concern" },
  { text: "Safety at the gate has improved a lot.", rating: 5, sentiment: "positive" },
  { text: "Homework load in Class 8 is a bit high.", rating: 3, sentiment: "suggestion" },
  { text: "Very happy with the Science teacher.", rating: 5, sentiment: "positive" },
];
