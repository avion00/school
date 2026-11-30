/**
 * Seeded mock data for the Attendance module. Deterministic (stable
 * screenshots and tests); dates are relative to "today".
 *
 * Built on the Student mocks: every existing mock student sits in their own
 * section's roster (same id, name, roll), and each section is topped up with
 * roster-only students so the school has ≈1,245 students. Today's numbers
 * match the dashboard: 1,245 enrolled, 1,150 present (incl. 37 late),
 * 58 absent (12 of them excused by approved leave), 37 not arrived yet.
 *
 * Only services/attendanceService.ts imports this file.
 */
import { fromMinutes, toMinutes } from "@/lib/attendance";
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { stampTenant } from "@/lib/tenancy/guard";
import { seedProfile, seedScale, seedSection } from "@/mocks/schools";
import { between, createMockStudents, mockAcademics, pick, rngFor } from "@/mocks/students";
import type {
  AttendanceRecord,
  AttendanceRules,
  CheckInEvent,
  CheckInMethod,
  Device,
  FollowUp,
  MarkStatus,
  RegisterState,
  RosterStudent,
  SectionRef,
  StudentLeaveRequest,
  StudentLeaveType,
  WeekdayKey,
} from "@/types/attendance";

/* ── Constants ────────────────────────────────────────────────────────── */

const todayTarget = () => ({ late: seedScale(37), absent: seedScale(46), excused: seedScale(12) });

/** The design's register (Class 8 · A): 42 students, P38 L2 A1 E1, 3 to review. */
const FEATURED_SECTION = "c8-A";
const FEATURED_SIZE = 42;
/** Classes whose registers aren't marked yet today (West Gate camera is offline). */
const notMarkedSections = () => ["c9-B", "c10-C"].map(seedSection);
const inProgressSections = () => ["c8-A", "c8-C", "c10-B", "c7-B"].map(seedSection);
/** Students not arrived yet, in the sections still marking. */
const pendingBySection = (): Map<string, number> =>
  new Map(([["c9-B", 14], ["c10-C", 13], ["c8-C", 4], ["c10-B", 3], ["c7-B", 3]] as const).map(([id, n]) => [seedSection(id), seedProfile().pinned ? n : Math.min(3, seedScale(n))]));

export const DEFAULT_RULES: AttendanceRules = {
  hours: { gateOpens: "07:30", schoolStart: "09:00", lateAfter: "09:10", absentAfter: "09:30", schoolEnds: "15:30" },
  workingDays: ["sun", "mon", "tue", "wed", "thu", "fri"],
  methods: { face: true, rfid: true, qr: true, manual: true, periodWise: false },
  actions: {
    autoMarkAbsent: true,
    notifyParents: true,
    excuseApprovedLeave: true,
    flagAtRisk: true,
    alertClassTeacher: true,
    weeklySummary: true,
    escalateToPrincipal: false,
  },
  atRiskThreshold: 75,
  teacherAlertAfter: 3,
  escalateBelow: 70,
  general: { academicYear: "2025–26", registerLockDays: 7, allowTeacherEdits: true },
  late: { graceMinutes: 10, lateCountsAsHalfDay: false, chronicAfterDays: 10 },
  notifications: { channels: ["sms", "app"], quietHoursFrom: "20:00", quietHoursTo: "07:00", language: "en" },
  permissions: { teachersCanMarkPast: false, teachersCanExcuse: false, parentsSeeDaily: true },
  custom: [],
};

export const WEEKDAY_KEYS: WeekdayKey[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/* ── Helpers ──────────────────────────────────────────────────────────── */

const pad = (n: number) => String(n).padStart(2, "0");

function shuffled<T>(rand: () => number, list: T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/* ── Structure & rosters ──────────────────────────────────────────────── */

function buildSections(): SectionRef[] {
  return mockAcademics().sections.map((s) => {
    const grade = Number(s.classId.slice(1));
    return {
      classId: s.classId,
      sectionId: s.id,
      className: s.className,
      section: s.name,
      label: `${grade}${s.name}`,
      grade,
      shift: grade <= 5 ? "morning" : "day",
    };
  });
}

/** The design school: 38–45 per section, 42 for the featured one. Others: shared evenly. */
function enrolment(sections: SectionRef[], minimum: Map<string, number>): Map<string, number> {
  const school = seedProfile();
  const TOTAL_ENROLLED = school.students;
  if (!school.pinned) {
    const base = Math.floor(TOTAL_ENROLLED / sections.length);
    return new Map(sections.map((s, i) => [s.sectionId, base + (i < TOTAL_ENROLLED % sections.length ? 1 : 0)]));
  }
  const rand = rngFor("att-enrolment");
  const sizes = new Map(sections.map((s) => [s.sectionId, s.sectionId === FEATURED_SECTION ? FEATURED_SIZE : Math.max(minimum.get(s.sectionId) ?? 0, between(rand, 38, 45))]));
  let total = [...sizes.values()].reduce((a, b) => a + b, 0);
  const adjustable = sections.map((s) => s.sectionId).filter((id) => id !== FEATURED_SECTION);
  let i = 0;
  while (total !== TOTAL_ENROLLED && i < 10_000) {
    const id = adjustable[i % adjustable.length];
    const size = sizes.get(id) ?? 40;
    if (total < TOTAL_ENROLLED && size < 46) {
      sizes.set(id, size + 1);
      total++;
    } else if (total > TOTAL_ENROLLED && size > Math.max(37, minimum.get(id) ?? 0)) {
      sizes.set(id, size - 1);
      total--;
    }
    i++;
  }
  return sizes;
}

function rosterOnlyStudent(sectionId: string, roll: number): RosterStudent {
  const rand = rngFor(`att-roster-${sectionId}-${roll}`);
  const male = rand() < 0.52;
  const school = seedProfile();
  const first = pick(rand, male ? school.boyNames : school.girlNames);
  const last = pick(rand, school.surnames);
  const father = rand() < 0.6;
  return {
    id: `ros-${school.tag}${sectionId}-${roll}`,
    name: `${first} ${last}`,
    roll,
    photoUrl: null,
    sectionId,
    hasProfile: false,
    guardianName: `${pick(rand, father ? school.fatherNames : school.motherNames)} ${last}`,
    guardianRelation: father ? "Father" : "Mother",
    guardianPhone: `+977-98${between(rand, 10_000_000, 49_999_999)}`,
    gender: male ? "Male" : "Female",
  };
}

function buildRosters(sections: SectionRef[], now: Date): Record<string, RosterStudent[]> {
  const students = createMockStudents(now).filter((s) => s.status === "active" && s.sectionId);
  const bySection = new Map<string, RosterStudent[]>();
  for (const s of students) {
    const list = bySection.get(s.sectionId ?? "") ?? [];
    list.push({
      id: s.id,
      name: s.name,
      roll: s.roll ?? 0,
      photoUrl: s.photoUrl,
      sectionId: s.sectionId ?? "",
      hasProfile: true,
      guardianName: s.guardianName ?? "",
      guardianRelation: s.guardians[0]?.relation === "mother" ? "Mother" : "Father",
      guardianPhone: (s.guardianPhone ?? "").replace(" ", "-"),
      gender: s.gender || "Other",
    });
    bySection.set(s.sectionId ?? "", list);
  }
  const sizes = enrolment(sections, new Map([...bySection.entries()].map(([k, v]) => [k, v.length])));
  const rosters: Record<string, RosterStudent[]> = {};
  for (const sec of sections) {
    const known = bySection.get(sec.sectionId) ?? [];
    const size = sizes.get(sec.sectionId) ?? 40;
    const taken = new Set(known.map((s) => s.roll));
    const list = [...known];
    let roll = 1;
    while (list.length < size) {
      if (!taken.has(roll)) list.push(rosterOnlyStudent(sec.sectionId, roll));
      roll++;
    }
    rosters[sec.sectionId] = list.sort((a, b) => a.roll - b.roll);
  }
  return rosters;
}

/**
 * How likely each student is to attend on a normal day. Most are 0.88–0.99;
 * a few are at risk (below 75%) and some of those are chronic absentees.
 */
function buildPropensity(sections: SectionRef[], rosters: Record<string, RosterStudent[]>): Record<string, number> {
  const rand = rngFor("att-propensity");
  const out: Record<string, number> = {};
  const atRiskPool: string[] = [];
  for (const sec of sections) {
    const base = 0.9 + rand() * 0.07;
    for (const st of rosters[sec.sectionId]) {
      out[st.id] = Math.min(0.995, base + (rand() - 0.4) * 0.08);
      if (sec.sectionId !== FEATURED_SECTION) atRiskPool.push(st.id);
    }
  }
  // 23 at-risk students, 7 of them chronic.
  const chronic = seedScale(7);
  shuffled(rand, atRiskPool)
    .slice(0, seedScale(23))
    .forEach((id, i) => {
      out[id] = i < chronic ? 0.55 + rand() * 0.1 : 0.66 + rand() * 0.07;
    });
  return out;
}

/* ── Daily status (history) ───────────────────────────────────────────── */

const METHOD_WEIGHTS: [CheckInMethod, number][] = [
  ["face", 0.48],
  ["rfid", 0.32],
  ["qr", 0.12],
  ["manual", 0.08],
];

export function pickMethod(rand: () => number, manualBias = 0): CheckInMethod {
  let r = rand() * (1 + manualBias);
  for (const [m, w] of METHOD_WEIGHTS) {
    if (r < w) return m;
    r -= w;
  }
  return "manual";
}

/** On-time arrivals cluster around 8:40; late ones land 9:11–9:28. */
export function arrivalMinutes(rand: () => number, late: boolean, rules = DEFAULT_RULES): number {
  if (late) return toMinutes(rules.hours.lateAfter) + 1 + Math.floor(rand() * 9);
  const open = toMinutes(rules.hours.gateOpens);
  const latest = toMinutes(rules.hours.lateAfter);
  // Triangular-ish distribution peaking 20 minutes before school starts.
  const peak = toMinutes(rules.hours.schoolStart) - 20;
  const u = (rand() + rand() + rand()) / 3;
  const m = u < 0.5 ? open + (peak - open) * (u * 2) : peak + (latest - peak) * ((u - 0.5) * 2);
  return Math.min(latest, Math.max(open, Math.round(m)));
}

export interface LocationRef {
  location: string;
  deviceId: string;
}

const LOCATIONS: Record<CheckInMethod, LocationRef[]> = {
  face: [
    { location: "Main Gate", deviceId: "dev-cam-main" },
    { location: "East Gate", deviceId: "dev-cam-east" },
    { location: "Parking Area", deviceId: "dev-cam-park" },
  ],
  rfid: [
    { location: "Main Gate", deviceId: "dev-rfid-main-1" },
    { location: "Main Gate", deviceId: "dev-rfid-main-2" },
    { location: "East Gate", deviceId: "dev-rfid-east" },
    { location: "Parking Area", deviceId: "dev-rfid-park" },
  ],
  qr: [
    { location: "Main Gate", deviceId: "dev-qr-main" },
    { location: "East Gate", deviceId: "dev-qr-east" },
    { location: "Reception", deviceId: "dev-qr-reception" },
  ],
  manual: [{ location: "Classroom", deviceId: "manual" }],
};

export const locationFor = (rand: () => number, method: CheckInMethod) => pick(rand, LOCATIONS[method]);

/** A past (or seeded) day's status for one student. */
export function historicalRecord(student: RosterStudent, propensity: number, date: string, rules = DEFAULT_RULES): AttendanceRecord {
  const rand = rngFor(`att-day-${student.id}-${date}`);
  let p = propensity;
  // Class 9 · B drops on Fridays (the AI insight finds this).
  if (student.sectionId === "c9-B" && parseIsoDay(date).getDay() === 5) p -= 0.14;
  const r = rand();
  let status: MarkStatus;
  if (r < p - 0.035) status = "present";
  else if (r < p) status = "late";
  else status = rand() < 0.18 ? "excused" : "absent";
  const arrived = status === "present" || status === "late";
  const method = arrived ? pickMethod(rand) : null;
  const loc = method ? locationFor(rand, method) : null;
  return {
    studentId: student.id,
    sectionId: student.sectionId,
    date,
    status,
    checkInAt: arrived ? fromMinutes(arrivalMinutes(rand, status === "late", rules)) : null,
    method,
    deviceId: loc?.deviceId ?? null,
    confidence: method === "face" ? 0.93 + rand() * 0.06 : null,
    needsReview: false,
    note: null,
    parentNotifiedAt: status === "absent" ? "09:35" : null,
    leaveId: null,
    markedBy: method === "manual" ? "manual" : "auto",
  };
}

/* ── Today ────────────────────────────────────────────────────────────── */

interface TodayPlan {
  records: AttendanceRecord[];
  states: Record<string, RegisterState>;
  /** Students who haven't arrived yet (record status null). */
  pending: string[];
  /** Excused students: they get the approved leave requests covering today. */
  excused: string[];
}

/** 8A as in Image 3: three low-confidence matches to review, one absent with parents notified. */
function featuredToday(roster: RosterStudent[], date: string, rules: AttendanceRules): AttendanceRecord[] {
  const rand = rngFor(`att-today-${FEATURED_SECTION}`);
  return roster.map((st, i) => {
    const base = historicalRecord(st, 1, date, rules);
    // Rolls 3 and 10 → late + review; roll 9 → absent (review, parents notified); roll 6 late; one excused.
    const status: MarkStatus = st.roll === 9 ? "absent" : st.roll === 3 || st.roll === 6 ? "late" : st.roll === 21 ? "excused" : "present";
    const review = st.roll === 3 || st.roll === 10 || st.roll === 9;
    const arrived = status === "present" || status === "late";
    const method: CheckInMethod | null = arrived ? (["face", "rfid", "face", "qr"] as CheckInMethod[])[i % 4] : null;
    const minute = toMinutes("08:50") + i;
    return {
      ...base,
      status,
      checkInAt: arrived ? fromMinutes(status === "late" ? toMinutes(rules.hours.lateAfter) + 2 + (i % 5) : Math.min(minute, toMinutes(rules.hours.lateAfter) - 1)) : null,
      method,
      deviceId: method ? locationFor(rand, method).deviceId : null,
      confidence: method === "face" ? (review ? 0.61 + rand() * 0.08 : 0.94 + rand() * 0.05) : null,
      needsReview: review,
      note: review ? (status === "absent" ? "No check-in — confirm absence" : "Low-confidence face match — confirm") : null,
      parentNotifiedAt: status === "absent" ? "09:20" : null,
      markedBy: "auto",
    };
  });
}

function buildToday(sections: SectionRef[], rosters: Record<string, RosterStudent[]>, propensity: Record<string, number>, date: string, rules: AttendanceRules): TodayPlan {
  const rand = rngFor(`att-today-${date.slice(0, 4)}`);
  const states: Record<string, RegisterState> = {};
  const records: AttendanceRecord[] = [];
  const pending: string[] = [];
  const excused: string[] = [];
  const notMarked = notMarkedSections();
  const inProgress = inProgressSections();
  const waiting = pendingBySection();

  // Spread late / absent / excused over the other sections, weighted towards weaker classes.
  const others = sections.filter((s) => s.sectionId !== FEATURED_SECTION);
  const quota = new Map<string, { late: number; absent: number; excused: number }>(others.map((s) => [s.sectionId, { late: 0, absent: 0, excused: 0 }]));
  const featured = rosters[FEATURED_SECTION];
  const fLate = 2;
  const fAbsent = 1;
  const fExcused = 1;
  const weightOf = (id: string) => {
    const roster = rosters[id];
    const avg = roster.reduce((n, s) => n + (propensity[s.id] ?? 0.9), 0) / roster.length;
    return Math.max(0.02, 1 - avg) + (notMarked.includes(id) ? 0.03 : 0);
  };
  const distribute = (key: "late" | "absent" | "excused", total: number) => {
    const weights = others.map((s) => weightOf(s.sectionId));
    const sum = weights.reduce((a, b) => a + b, 0);
    for (let n = 0; n < total; n++) {
      let r = rand() * sum;
      let idx = 0;
      while (r > weights[idx] && idx < weights.length - 1) r -= weights[idx++];
      const q = quota.get(others[idx].sectionId);
      if (q) q[key]++;
    }
  };
  const target = todayTarget();
  distribute("late", target.late - fLate);
  distribute("absent", target.absent - fAbsent);
  distribute("excused", target.excused - fExcused);

  records.push(...featuredToday(featured, date, rules));
  excused.push(...records.filter((r) => r.status === "excused").map((r) => r.studentId));
  states[FEATURED_SECTION] = "in-progress";

  for (const sec of others) {
    const q = quota.get(sec.sectionId) ?? { late: 0, absent: 0, excused: 0 };
    const roster = rosters[sec.sectionId];
    const secRand = rngFor(`att-today-${sec.sectionId}-${date}`);
    // Weakest attenders are absent first; the rest is random.
    const byRisk = [...roster].sort((a, b) => (propensity[a.id] ?? 0.9) - (propensity[b.id] ?? 0.9) + (secRand() - 0.5) * 0.08);
    const absentIds = new Set(byRisk.slice(0, q.absent).map((s) => s.id));
    const rest = shuffled(secRand, byRisk.slice(q.absent));
    const excusedIds = new Set(rest.slice(0, q.excused).map((s) => s.id));
    const lateIds = new Set(rest.slice(q.excused, q.excused + q.late).map((s) => s.id));
    const pendingIds = new Set(rest.slice(q.excused + q.late, q.excused + q.late + (waiting.get(sec.sectionId) ?? 0)).map((s) => s.id));
    const manualBias = notMarked.includes(sec.sectionId) ? 0.6 : 0;
    for (const st of roster) {
      const status: MarkStatus | null = absentIds.has(st.id) ? "absent" : excusedIds.has(st.id) ? "excused" : lateIds.has(st.id) ? "late" : pendingIds.has(st.id) ? null : "present";
      const arrived = status === "present" || status === "late";
      const method = arrived ? pickMethod(secRand, manualBias) : null;
      const loc = method ? locationFor(secRand, method) : null;
      records.push({
        studentId: st.id,
        sectionId: sec.sectionId,
        date,
        status,
        checkInAt: arrived ? fromMinutes(arrivalMinutes(secRand, status === "late", rules)) : null,
        method,
        deviceId: loc?.deviceId ?? null,
        confidence: method === "face" ? 0.92 + secRand() * 0.07 : null,
        needsReview: false,
        note: null,
        parentNotifiedAt: status === "absent" ? fromMinutes(toMinutes("09:05") + Math.floor(secRand() * 15)) : null,
        leaveId: null,
        markedBy: method === "manual" ? "manual" : "auto",
      });
      if (status === null) pending.push(st.id);
      if (status === "excused") excused.push(st.id);
    }
    states[sec.sectionId] = notMarked.includes(sec.sectionId) ? "not-marked" : inProgress.includes(sec.sectionId) ? "in-progress" : "completed";
  }
  return { records, states, pending, excused };
}

/* ── Devices ──────────────────────────────────────────────────────────── */

function buildDevices(): Device[] {
  const d = (id: string, name: string, kind: Device["kind"], location: string, battery: number, lastSync: string, featured = false, status: Device["status"] = "online"): Device => ({
    id,
    name,
    kind,
    location,
    status,
    battery,
    lastSync,
    countToday: 0,
    featured,
  });
  return [
    d("dev-cam-main", "Main Gate Camera", "camera", "Main Gate", 62, "08:54", true),
    d("dev-cam-east", "East Gate Camera", "camera", "East Gate", 88, "08:53", true),
    d("dev-cam-west", "West Gate Camera", "camera", "West Gate", 81, "08:51", true, "offline"),
    d("dev-cam-park", "Parking Camera", "camera", "Parking Area", 54, "08:52", true),
    d("dev-cam-library", "Library Entrance Camera", "camera", "Library", 93, "08:54"),
    d("dev-cam-hall", "Assembly Hall Camera", "camera", "Assembly Hall", 76, "08:50"),
    d("dev-cam-blockb", "Block B Corridor Camera", "camera", "Block B", 69, "08:53"),
    d("dev-cam-science", "Science Wing Camera", "camera", "Science Wing", 85, "08:52"),
    d("dev-rfid-main-1", "Main Gate RFID 1", "rfid", "Main Gate", 97, "08:54"),
    d("dev-rfid-main-2", "Main Gate RFID 2", "rfid", "Main Gate", 91, "08:54"),
    d("dev-rfid-east", "East Gate RFID", "rfid", "East Gate", 72, "08:53"),
    d("dev-rfid-west", "West Gate RFID", "rfid", "West Gate", 38, "08:49"),
    d("dev-rfid-park", "Parking RFID", "rfid", "Parking Area", 66, "08:52"),
    d("dev-rfid-staff", "Staff Room RFID", "rfid", "Staff Room", 99, "08:41"),
    d("dev-rfid-library", "Library RFID", "rfid", "Library", 83, "08:47"),
    d("dev-rfid-canteen", "Canteen RFID", "rfid", "Canteen", 58, "08:30"),
    d("dev-rfid-blocka", "Block A RFID", "rfid", "Block A", 74, "08:48"),
    d("dev-rfid-blockb", "Block B RFID", "rfid", "Block B", 18, "08:45"),
    d("dev-qr-main", "Main Gate Kiosk", "qr-kiosk", "Main Gate", 100, "08:54"),
    d("dev-qr-east", "East Gate Kiosk", "qr-kiosk", "East Gate", 100, "08:53"),
    d("dev-qr-reception", "Reception Kiosk", "qr-kiosk", "Reception", 100, "08:52"),
    d("dev-qr-blocka", "Block A Kiosk", "qr-kiosk", "Block A", 100, "08:40"),
    d("dev-qr-blockb", "Block B Kiosk", "qr-kiosk", "Block B", 100, "08:38"),
    d("dev-qr-hall", "Assembly Hall Kiosk", "qr-kiosk", "Assembly Hall", 100, "08:35"),
    d("dev-qr-library", "Library Kiosk", "qr-kiosk", "Library", 100, "08:44"),
  ];
}

/* ── Events (today's feed) ────────────────────────────────────────────── */

function buildEvents(records: AttendanceRecord[], rosterIndex: Map<string, RosterStudent>, sectionLabel: Map<string, string>, date: string, rules: AttendanceRules): CheckInEvent[] {
  const day = parseIsoDay(date);
  const where = new Map(buildDevices().map((d) => [d.id, d.location]));
  const events: CheckInEvent[] = records
    .filter((r) => r.checkInAt && r.method)
    .map((r) => {
      const st = rosterIndex.get(r.studentId);
      const [h, m] = (r.checkInAt ?? "08:00").split(":").map(Number);
      const sec = Math.floor(rngFor(`att-sec-${r.studentId}-${date}`)() * 60);
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, sec);
      return {
        id: `evt-${r.studentId}`,
        at: at.toISOString(),
        time: `${pad(h)}:${pad(m)}:${pad(sec)}`,
        studentId: r.studentId,
        studentName: st?.name ?? "Student",
        photoUrl: st?.photoUrl ?? null,
        classLabel: sectionLabel.get(r.sectionId) ?? "",
        method: r.method ?? "manual",
        location: r.deviceId === "manual" ? "Classroom" : (where.get(r.deviceId ?? "") ?? "Main Gate"),
        deviceId: r.deviceId ?? "manual",
        confidence: r.confidence,
        result: r.status === "late" || toMinutes(r.checkInAt ?? "00:00") > toMinutes(rules.hours.lateAfter) ? "late" : "on-time",
      };
    });
  // Two faces the cameras couldn't match, among the latest arrivals (so they show near the top of the feed).
  const rand = rngFor(`att-unknown-${date}`);
  const latest = events.reduce((max, e) => (e.time > max ? e.time : max), "08:55:00");
  const latestMin = toMinutes(latest.slice(0, 5));
  const unknownTimes = [1, 4].map((back) => `${fromMinutes(latestMin - back)}:${pad(Math.floor(rand() * 60))}`);
  for (const [i, time] of unknownTimes.entries()) {
    const [h, m, s] = time.split(":").map(Number);
    events.push({
      id: `evt-unknown-${i}`,
      at: new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, s).toISOString(),
      time,
      studentId: null,
      studentName: "Unrecognised face",
      photoUrl: null,
      classLabel: "—",
      method: "face",
      location: i === 0 ? "Main Gate" : "East Gate",
      deviceId: i === 0 ? "dev-cam-main" : "dev-cam-east",
      confidence: 0.38 + rand() * 0.1,
      result: "unknown",
    });
  }
  return events.sort((a, b) => b.at.localeCompare(a.at));
}

/* ── Leave ────────────────────────────────────────────────────────────── */

const LEAVE_REASONS: Record<StudentLeaveType, string[]> = {
  sick: ["Fever and cold.", "Stomach infection, doctor advised rest.", "Viral fever.", "Dental appointment."],
  family: ["Family function in Kathmandu.", "Grandmother's puja in the village.", "Sister's wedding."],
  event: ["School event.", "Inter-school football match.", "District art competition."],
  other: ["Personal work.", "Passport appointment.", "Travelling with family."],
};

function addDays(iso: string, n: number) {
  return isoDay(shift(parseIsoDay(iso), { days: n }));
}

function buildLeaves(rosters: Record<string, RosterStudent[]>, sectionLabel: Map<string, string>, excusedToday: string[], absentToday: string[], today: string, now: Date): StudentLeaveRequest[] {
  const rand = rngFor("att-leaves");
  const index = new Map(Object.values(rosters).flat().map((s) => [s.id, s]));
  const all = Object.values(rosters).flat();
  const mk = (st: RosterStudent, type: StudentLeaveType, from: string, days: number, status: StudentLeaveRequest["status"], i: number, attachment: StudentLeaveRequest["attachment"] = null, reason?: string): StudentLeaveRequest => {
    const to = addDays(from, days - 1);
    const submitted = shift(parseIsoDay(from), { days: -1 - (i % 3), hours: 8 + (i % 10) });
    return {
      id: `sl-${String(i + 1).padStart(3, "0")}`,
      student: { id: st.id, name: st.name, photoUrl: st.photoUrl },
      classLabel: sectionLabel.get(st.sectionId) ?? "",
      sectionId: st.sectionId,
      type,
      from,
      to,
      days,
      reason: reason ?? pick(rand, LEAVE_REASONS[type]),
      submittedBy: st.guardianRelation,
      channel: "parent-app",
      attachment,
      status,
      submittedAt: (submitted > now ? shift(now, { hours: -3 - i }) : submitted).toISOString(),
      decidedAt: status === "pending" ? null : shift(submitted, { hours: 1 + (i % 4) }).toISOString(),
      rejectReason: status === "rejected" ? "Exam on these dates — please attend." : null,
    };
  };
  const out: StudentLeaveRequest[] = [];
  let i = 0;
  // Approved leave covering today = today's excused students.
  for (const id of excusedToday) {
    const st = index.get(id);
    if (!st) continue;
    const type: StudentLeaveType = pick(rand, ["sick", "sick", "family", "event", "other"] as StudentLeaveType[]);
    out.push(mk(st, type, addDays(today, -Math.floor(rand() * 2)), 2 + Math.floor(rand() * 2), "approved", i++, type === "sick" && rand() < 0.6 ? { name: "medical_note.jpg", kind: "image" } : null));
  }
  // More approved earlier this week, a few rejected.
  const pool = shuffled(rand, all.filter((s) => !excusedToday.includes(s.id)));
  for (let n = 0; n < 12; n++) out.push(mk(pool[n], pick(rand, ["sick", "family", "other"] as StudentLeaveType[]), addDays(today, -1 - (n % 5)), 1, "approved", i++));
  for (let n = 12; n < 15; n++) out.push(mk(pool[n], "other", addDays(today, -2 - (n % 4)), 1, "rejected", i++));
  // Pending (Image 6).
  // Requests that start today come from families whose child is away today (approving them excuses today).
  const awayToday = shuffled(rand, absentToday.filter((id) => !excusedToday.includes(id)))
    .map((id) => index.get(id))
    .filter((st): st is RosterStudent => Boolean(st));
  let away = 0;
  const later = pool.slice(20, 26);
  const pendingPlan: [StudentLeaveType, number, number, StudentLeaveRequest["attachment"], string?][] = [
    ["sick", 0, 3, { name: "medical_note.jpg", kind: "image" }, "Fever and cold."],
    ["family", 1, 3, { name: "invitation.pdf", kind: "pdf" }, "Family function in Kathmandu."],
    ["event", 0, 1, null, "School event."],
    ["other", 1, 1, null, "Personal work."],
    ["sick", 1, 2, null, "Viral fever."],
    ["family", 3, 2, null, "Grandmother's puja in the village."],
  ];
  pendingPlan.forEach(([type, offset, days, att, reason], n) => {
    const st = offset === 0 && away < awayToday.length ? awayToday[away++] : later[n];
    out.push(mk(st, type, addDays(today, offset), days, "pending", i++, att, reason));
  });
  return out;
}

/* ── Follow-ups ───────────────────────────────────────────────────────── */

function buildFollowUps(rosters: Record<string, RosterStudent[]>, propensity: Record<string, number>, sectionLabel: Map<string, string>, now: Date): FollowUp[] {
  const rand = rngFor("att-followups");
  const all = Object.values(rosters).flat();
  const risky = all.filter((s) => (propensity[s.id] ?? 1) < 0.75).sort((a, b) => (propensity[a.id] ?? 0) - (propensity[b.id] ?? 0));
  const replies = ["Sick — will send note", "Will improve soon", "Ok, thank you", null, "Travelling, back Monday", null, "Please call after 5 PM", null];
  const reasons: [FollowUp["reason"], string][] = [
    ["absent-streak", "Absent 3+ days"],
    ["below-threshold", "Below 75%"],
    ["frequent-late", "Frequent late"],
  ];
  const statuses: FollowUp["status"][] = ["resolved", "waiting", "escalated", "waiting", "waiting", "resolved", "waiting", "escalated"];
  return risky.slice(0, 8).map((st, i) => {
    const [reason, reasonLabel] = reasons[i % reasons.length];
    return {
      id: `fu-${i + 1}`,
      student: { id: st.id, name: st.name, photoUrl: st.photoUrl },
      classLabel: sectionLabel.get(st.sectionId) ?? "",
      reason,
      reasonLabel,
      parentPhone: st.guardianPhone,
      channels: [
        { channel: "sms", status: "delivered" },
        { channel: i % 3 === 1 ? "app" : "call", status: rand() < 0.8 ? "delivered" : "sent" },
      ],
      parentReply: replies[i % replies.length],
      status: statuses[i % statuses.length],
      createdAt: shift(now, { hours: -1 - i * 3 }).toISOString(),
      audience: "parent",
    };
  });
}

/* ── Seed ─────────────────────────────────────────────────────────────── */

export interface AttendanceSeed {
  today: string;
  sections: SectionRef[];
  rosters: Record<string, RosterStudent[]>;
  propensity: Record<string, number>;
  todayRecords: AttendanceRecord[];
  states: Record<string, RegisterState>;
  pending: string[];
  devices: Device[];
  events: CheckInEvent[];
  leaves: StudentLeaveRequest[];
  followUps: FollowUp[];
  rules: AttendanceRules;
}

export function createAttendanceSeed(now = new Date()): AttendanceSeed {
  const today = isoDay(now);
  const rules = structuredClone(DEFAULT_RULES);
  const sections = buildSections();
  if (seedProfile().empty) {
    return {
      today, sections, rules, rosters: Object.fromEntries(sections.map((s) => [s.sectionId, []])), propensity: {}, todayRecords: [],
      states: Object.fromEntries(sections.map((s) => [s.sectionId, "not-marked" as RegisterState])), pending: [], devices: [], events: [], leaves: [], followUps: [],
    };
  }
  const rosters = buildRosters(sections, now);
  const propensity = buildPropensity(sections, rosters);
  const plan = buildToday(sections, rosters, propensity, today, rules);
  const rosterIndex = new Map(Object.values(rosters).flat().map((s) => [s.id, s]));
  const sectionLabel = new Map(sections.map((s) => [s.sectionId, s.label]));
  const absentToday = plan.records.filter((r) => r.status === "absent" && !r.needsReview).map((r) => r.studentId);
  const leaves = buildLeaves(rosters, sectionLabel, plan.excused, absentToday, today, now);
  // Tie today's excused records to their leave.
  for (const r of plan.records) {
    if (r.status !== "excused") continue;
    r.leaveId = leaves.find((l) => l.student.id === r.studentId && l.status === "approved")?.id ?? null;
  }
  const seed: AttendanceSeed = {
    today,
    sections,
    rosters,
    propensity,
    todayRecords: plan.records,
    states: plan.states,
    pending: plan.pending,
    devices: buildDevices(),
    events: buildEvents(plan.records, rosterIndex, sectionLabel, today, rules),
    leaves,
    followUps: buildFollowUps(rosters, propensity, sectionLabel, now),
    rules,
  };
  const { schoolId } = seedProfile();
  for (const rows of [seed.sections, ...Object.values(seed.rosters), seed.todayRecords, seed.devices, seed.events, seed.leaves, seed.followUps]) stampTenant<object>(rows, schoolId);
  return seed;
}
