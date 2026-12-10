/**
 * Parent tools (tenant store): appointments and staff availability, the
 * visitor log, volunteers and their shifts, and financial aid applications.
 * Seeded per school from that school's parents, staff accounts and events, so
 * the figures follow each school's size (Sunrise: 27 appointments this week,
 * 146 volunteers, 64 aid applications).
 */
import { DEFAULT_AID_WEIGHTS } from "@/lib/parents/aid";
import { daySlots } from "@/lib/parents/appointments";
import { currentSchoolId } from "@/lib/tenancy/context";
import { createTenantStore } from "@/lib/tenancy/tenantStore";
import { between, pick, rngFor } from "@/mocks/students";
import { ACCESS_TODAY } from "@/services/accessSession";
import { db as accessDb } from "@/services/accessStore";
import { db as commDb } from "@/services/commStore";
import { parentsData } from "@/services/parentsStore";
import type {
  AidApplication,
  AidRules,
  AidStatus,
  AidType,
  Appointment,
  AppointmentRole,
  IncomeBand,
  StaffAvailability,
  VisitorLogEntry,
  Volunteer,
  VolunteerShift,
} from "@/types/parents";

export interface ParentToolsData {
  version: number;
  staff: StaffAvailability[];
  appointments: Appointment[];
  visitors: VisitorLogEntry[];
  volunteers: Map<string, Volunteer>;
  shifts: VolunteerShift[];
  aid: AidApplication[];
  rules: AidRules;
  /** Appointment ids a reminder went out for. */
  reminded: Set<string>;
  seq: number;
}

/** This school's size against Sunrise (1,960 guardians). */
const shareOf = (guardians: number) => (n: number, min = 1) => Math.max(min, Math.round((n * guardians) / 1960));

const AID_YEAR = { from: "2025-04-14", to: "2026-04-13" };

export const DEFAULT_AID_RULES: AidRules = {
  weights: { ...DEFAULT_AID_WEIGHTS },
  budget: 1_200_000,
  recommendRole: "accountant",
  approveRole: "principal",
  window: { from: "2025-03-15", to: "2026-01-31" },
  requiredDocuments: ["Income certificate from the ward office", "Parents' citizenship", "Last report card"],
};

const PURPOSES: Record<AppointmentRole, string[]> = {
  principal: ["Admission for a younger child", "Concern about bullying", "Change of school next year", "Scholarship enquiry", "Feedback on the new timetable"],
  office: ["Collect transfer certificate", "Update address and phone", "ID card replacement", "Bus route change", "Character certificate"],
  accountant: ["Fee instalment plan", "Fee receipt correction", "Sibling discount question", "Late fee waiver request"],
  "class-teacher": ["Progress after the terminal exam", "Homework concerns", "Attendance this month", "Seating and eyesight"],
  counsellor: ["Exam stress", "Settling into a new school", "Career choices after Class 10", "Friendship problems"],
};

const SKILL_POOL: [string, number][] = [
  ["Engineer", 18], ["IT", 14], ["Doctor", 12], ["Driver", 11], ["Teacher", 10], ["Artist", 9], ["Cook", 9], ["Photographer", 8],
  ["Musician", 7], ["Accountant", 7], ["Nurse", 6], ["Carpenter", 5], ["Electrician", 5], ["Dancer", 5], ["Gardener", 5], ["Tailor", 4],
  ["Lawyer", 4], ["Banker", 4], ["Writer", 4], ["Coach", 4], ["Plumber", 3], ["Pharmacist", 3], ["Police officer", 3], ["Soldier", 3],
  ["Pilot", 2], ["Journalist", 3], ["Architect", 2], ["Farmer", 3], ["Shopkeeper", 3], ["Social worker", 2], ["Translator", 2],
  ["Event planner", 2], ["Video editor", 2], ["Yoga teacher", 2], ["Scientist", 2], ["Mechanic", 2], ["Counsellor", 2], ["Chef", 2],
];
const INTERESTS = ["Sports", "Stage", "Registration", "Library", "Trips", "Art", "Food", "First aid", "Photography"];

const SHIFT_PLAN: Record<string, { role: string; needed: number; hours: number; skill?: string }[]> = {
  "ev-quiz": [{ role: "Registration desk", needed: 2, hours: 3 }, { role: "Refreshments", needed: 3, hours: 3, skill: "Cook" }],
  "ev-ptm": [{ role: "Help desk", needed: 2, hours: 3 }],
  "ev-science": [{ role: "Registration desk", needed: 3, hours: 5 }, { role: "Guide for visitors", needed: 4, hours: 3, skill: "Engineer" }, { role: "First aid", needed: 1, hours: 5, skill: "Doctor" }],
  "ev-sports": [
    { role: "First aid", needed: 2, hours: 6, skill: "Doctor" }, { role: "Registration desk", needed: 3, hours: 4 }, { role: "Water stations", needed: 4, hours: 4 },
    { role: "Photography", needed: 1, hours: 6, skill: "Photographer" }, { role: "Sound and music", needed: 2, hours: 6, skill: "Musician" },
  ],
  "ev-results": [{ role: "Help desk", needed: 2, hours: 3 }],
  "ev-annual": [{ role: "Stage", needed: 3, hours: 5, skill: "Artist" }, { role: "Costumes", needed: 3, hours: 4, skill: "Tailor" }, { role: "Refreshments", needed: 4, hours: 5, skill: "Cook" }, { role: "Parking", needed: 2, hours: 5, skill: "Driver" }],
};
/** Future shifts seeded full; every other future shift is open (9 at Sunrise). */
const FILLED = new Set(["ev-ptm:Help desk", "ev-science:Registration desk", "ev-sports:Photography", "ev-results:Help desk", "ev-sports:First aid"]);

const pad = (n: number) => String(n).padStart(2, "0");
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Spread `total` over `weights`, whole numbers adding up exactly. */
function apportion(total: number, weights: number[]): number[] {
  const sum = weights.reduce((n, w) => n + w, 0) || 1;
  const raw = weights.map((w) => (w * total) / sum);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((n, x) => n + x, 0);
  const order = raw.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) if (left-- > 0) out[i]++;
  return out;
}

function hostsFor(): StaffAvailability[] {
  const users = accessDb().users.filter((u) => u.status !== "deactivated");
  const has = (role: string) => users.filter((u) => u.roles.some((r) => r.roleId === role));
  const out: StaffAvailability[] = [];
  const week = (from: string, to: string, days = [0, 1, 2, 3, 4, 5]) => days.map((weekday) => ({ weekday, from, to }));
  const principal = has("principal")[0];
  if (principal) out.push({ staffId: principal.id, name: principal.name, role: "principal", weeklySlots: week("10:00", "12:00"), blockedDates: [addDays(ACCESS_TODAY, 7)], maxPerDay: 4, slotMinutes: 30 });
  const office = has("office-admin")[0] ?? users.find((u) => u.type === "staff");
  if (office) out.push({ staffId: office.id, name: office.name, role: "office", weeklySlots: week("09:30", "15:30"), blockedDates: [], maxPerDay: 12, slotMinutes: 20 });
  const accountant = has("accountant")[0];
  if (accountant) out.push({ staffId: accountant.id, name: accountant.name, role: "accountant", weeklySlots: week("10:00", "13:00"), blockedDates: [], maxPerDay: 6, slotMinutes: 30 });
  const teachers = users.filter((u) => u.type === "teacher");
  const counsellor = teachers.find((t) => !t.roles.some((r) => r.roleId === "class-teacher"));
  if (counsellor) out.push({ staffId: counsellor.id, name: counsellor.name, role: "counsellor", weeklySlots: week("13:00", "15:00", [1, 3, 4]), blockedDates: [], maxPerDay: 4, slotMinutes: 30 });
  // After lessons, so class teachers never clash with their timetable.
  for (const t of teachers.filter((x) => x.roles.some((r) => r.roleId === "class-teacher")).slice(0, 4))
    out.push({ staffId: t.id, name: t.name, role: "class-teacher", weeklySlots: week("15:00", "16:00"), blockedDates: [], maxPerDay: 3, slotMinutes: 20 });
  return out;
}

function build(): ParentToolsData {
  const schoolId = currentSchoolId();
  const parents = parentsData();
  const guardians = [...parents.guardians.values()].filter((g) => g.status === "active");
  const share = shareOf(parents.seeded || guardians.length);
  const childrenOf = (id: string) => parents.links.filter((l) => l.guardianId === id).map((l) => l.studentId);
  const r = rngFor("parent-tools");
  const pickGuardian = () => guardians[Math.floor(r() * guardians.length)];
  const staff = hostsFor();

  /* ── Appointments ── */
  const appointments: Appointment[] = [];
  let n = 0;
  const book = (date: string, status: Appointment["status"], source: Appointment["source"] = "office", only?: AppointmentRole) => {
    const hosts = staff.filter((s) => !only || s.role === only);
    for (let tries = 0; tries < hosts.length * 2; tries++) {
      const host = hosts[Math.floor(r() * hosts.length)];
      if (!host) return;
      const free = daySlots(host, date, { booked: appointments }).filter((s) => s.free);
      if (!free.length) continue;
      const slot = free[Math.floor(r() * free.length)];
      const g = pickGuardian();
      appointments.push({
        id: `apt-${++n}`, schoolId, guardianId: g.id, studentIds: childrenOf(g.id).slice(0, 2), withStaffId: host.staffId, role: host.role,
        purpose: pick(r, PURPOSES[host.role]), mode: r() < 0.8 ? "in-person" : r() < 0.5 ? "phone" : "online", start: slot.start, end: slot.end,
        status, source, followUps: [], createdAt: `${addDays(date, -between(r, 1, 6))}T09:00`,
        ...(status === "completed" ? { outcome: "Discussed and agreed next steps with the family." } : {}),
      });
      return;
    }
  };
  // Earlier this month: finished meetings, 3 no-shows.
  const earlier = ["2025-11-03", "2025-11-05", "2025-11-09", "2025-11-12", "2025-11-16", "2025-11-18", "2025-11-20"];
  const noShows = new Set(apportion(share(3, 0), [1, 1, 1]).flatMap((k, i) => (k ? [i * 2] : [])));
  earlier.forEach((d, i) => {
    for (let k = 0; k < share(4); k++) book(d, noShows.has(i) && k === 0 ? "no-show" : "completed");
  });
  // This week (Sun 23 – Fri 28 Nov): 27 at Sunrise, 8 of them today.
  const week = ["2025-11-23", "2025-11-24", "2025-11-25", ACCESS_TODAY, "2025-11-27", "2025-11-28"];
  const perDay = apportion(share(27), [4, 5, 4, 8, 4, 2]);
  week.forEach((d, i) => {
    for (let k = 0; k < perDay[i]; k++) book(d, d < ACCESS_TODAY ? (r() < 0.06 ? "cancelled" : "completed") : "confirmed");
  });
  // Today before 10:30 has happened already.
  for (const a of appointments) {
    if (!a.start.startsWith(ACCESS_TODAY) || a.status !== "confirmed") continue;
    if (a.end <= `${ACCESS_TODAY}T10:30`) Object.assign(a, { status: "completed", outcome: "Met the family; nothing further needed." });
    else if (a.start <= `${ACCESS_TODAY}T10:30`) a.status = "checked-in";
  }
  // Requests from the parent app, waiting for the office.
  for (let k = 0; k < share(4); k++) book(["2025-11-27", "2025-11-30", "2025-12-01", "2025-12-02"][k % 4], "requested", "parent-app");
  // Cancelled ones don't count in "this week": top up so the week still totals 27.
  for (const a of appointments.filter((x) => x.status === "cancelled")) book(dateOf(a.start) < ACCESS_TODAY ? "2025-11-27" : dateOf(a.start), "confirmed");

  /* ── Visitor log (today) ── */
  const visitors: VisitorLogEntry[] = [];
  const WALK_INS = [["Delivery from the book supplier", "Office"], ["Collecting a child early", "Class teacher"], ["Fee payment", "Accountant"], ["Admission enquiry", "Office"], ["Meeting about the bus route", "Office"], ["Dropping off a lunch box", "Office"], ["Uniform supplier", "Office"]];
  let v = 0;
  const pass = () => `VP-${String(1000 + between(r, 0, 8999))}`;
  for (const a of appointments.filter((x) => x.start.startsWith(ACCESS_TODAY) && (x.status === "completed" || x.status === "checked-in"))) {
    const g = parents.guardians.get(a.guardianId)!;
    const host = staff.find((s) => s.staffId === a.withStaffId);
    visitors.push({ id: `vis-${++v}`, schoolId, visitorName: `${g.firstName} ${g.lastName}`, relation: "Parent", guardianId: g.id, appointmentId: a.id, purpose: a.purpose, host: host?.name ?? "Office", checkInAt: `${a.start}:00`, ...(a.status === "completed" ? { checkOutAt: `${a.end}:00` } : {}), passCode: pass() });
  }
  for (let k = 0; k < share(9); k++) {
    const [purpose, host] = WALK_INS[k % WALK_INS.length];
    const g = k % 3 === 2 ? null : pickGuardian();
    const inAt = `${ACCESS_TODAY}T${pad(8 + Math.floor(k / 4))}:${pad((k * 13) % 60)}:00`;
    visitors.push({
      id: `vis-${++v}`, schoolId, visitorName: g ? `${g.firstName} ${g.lastName}` : pick(r, ["Ramesh Adhikari", "Sunil Gurung", "Kamala Rai", "Deepak Shah"]),
      relation: g ? "Parent" : "Visitor", guardianId: g?.id, purpose, host, checkInAt: inAt, passCode: pass(),
      ...(k < share(9) - share(3) ? { checkOutAt: inAt.replace(/T(\d\d)/, (_, h) => `T${pad(Number(h) + 1)}`) } : {}),
    });
  }

  /* ── Volunteers ── */
  const count = Math.min(guardians.length, share(146));
  const ordered = [...guardians].sort((a, b) => Number(b.tags.includes("PTA member")) - Number(a.tags.includes("PTA member")) || (rngFor(`vol-${a.id}`)() - rngFor(`vol-${b.id}`)()));
  const chosen = ordered.slice(0, count);
  const volunteers = new Map<string, Volunteer>();
  chosen.forEach((g, i) => {
    const rv = rngFor(`volunteer-${g.id}`);
    volunteers.set(g.id, {
      guardianId: g.id, skills: [], availability: (["weekdays", "weekends", "events-only", "events-only"] as const)[i % 4], interests: [pick(rv, INTERESTS), pick(rv, INTERESTS)].filter((x, j, all) => all.indexOf(x) === j),
      backgroundCheckStatus: i % 5 === 4 ? "pending" : i % 3 === 0 ? "done" : "not-required", hoursLogged: 0, lastVolunteeredOn: null, timesAsked: between(rv, 0, 3),
    });
  });
  const list = [...volunteers.values()];
  let slot = 0;
  for (const [skill, k] of SKILL_POOL) {
    for (let j = 0; j < Math.max(1, Math.round((k * count) / 146)) && list.length; j++) {
      for (let tries = 0; tries < list.length; tries++) {
        const target = list[(slot++ * 7919) % list.length];
        if (target.skills.length < 3 && !target.skills.includes(skill)) {
          target.skills.push(skill);
          break;
        }
      }
    }
  }

  /* ── Shifts from the school's events ── */
  const events = commDb().events;
  const shifts: VolunteerShift[] = [];
  let sh = 0;
  for (const ev of events) {
    for (const plan of SHIFT_PLAN[ev.id] ?? []) {
      const past = ev.start < ACCESS_TODAY;
      const key = `${ev.id}:${plan.role}`;
      const full = past || FILLED.has(key);
      const fits = list.filter((x) => (!plan.skill || x.skills.includes(plan.skill)) && !shifts.some((s) => s.date === ev.start && s.assignedGuardianIds.includes(x.guardianId)));
      const take = Math.min(fits.length, full ? plan.needed : Math.floor(plan.needed / 3));
      const assigned = fits.slice(sh % 3, (sh % 3) + take).map((x) => x.guardianId);
      shifts.push({
        id: `shf-${++sh}`, schoolId, eventId: ev.id, eventTitle: ev.title, date: ev.start, ...plan, assignedGuardianIds: assigned, invitedGuardianIds: [...assigned],
        checkedInGuardianIds: past ? assigned : [], status: past ? "done" : assigned.length >= plan.needed ? "filled" : "open",
      });
    }
  }
  // Hours this year: 1,280 at Sunrise including the finished shifts.
  const doneHours = shifts.filter((s) => s.status === "done").reduce((h, s) => h + s.hours * s.checkedInGuardianIds.length, 0);
  const hours = apportion(Math.max(0, share(1280) - doneHours), list.map((_, i) => (i % 7 === 6 ? 0 : 1 + ((i * 37) % 9))));
  list.forEach((x, i) => {
    x.hoursLogged = hours[i];
    x.lastVolunteeredOn = hours[i] ? addDays("2025-11-21", -((i * 11) % 120)) : null;
  });

  /* ── Financial aid ── */
  const families = [...parents.families.values()];
  const tagged = (f: (typeof families)[number]) => f.guardianIds.some((id) => parents.guardians.get(id)?.tags.includes("Scholarship family"));
  const famOrder = [...families].sort((a, b) => Number(tagged(b)) - Number(tagged(a)) || rngFor(`aid-${a.id}`)() - rngFor(`aid-${b.id}`)());
  const total = Math.min(famOrder.length, share(64));
  const statusCounts = apportion(total, [6, 9, 4, 38, 7]);
  const statuses: AidStatus[] = (["submitted", "under-review", "needs-info", "approved", "rejected"] as const).flatMap((s, i) => Array(statusCounts[i]).fill(s));
  const amounts = apportion(Math.round(share(840_000) / 100), Array.from({ length: statusCounts[3] }, (_, i) => 3 + ((i * 7) % 9))).map((x) => x * 100);
  const types: AidType[] = ["need-based", "need-based", "need-based", "merit", "sibling", "staff", "special-case"];
  const rules = { ...DEFAULT_AID_RULES, budget: Math.round(share(1_200_000) / 1000) * 1000 };
  const recommender = staff.find((s) => s.role === "accountant");
  const approver = staff.find((s) => s.role === "principal");
  let approvedIndex = 0;
  const aid: AidApplication[] = statuses.map((status, i) => {
    const f = famOrder[i];
    const g = parents.guardians.get(f.primaryPayerGuardianId ?? f.guardianIds[0])!;
    const ra = rngFor(`aid-app-${f.id}`);
    const submitted = addDays("2025-11-24", -between(ra, 2, 200));
    const type = types[i % types.length];
    const members = between(ra, 3, 7);
    const decided = status === "approved" || status === "rejected";
    const amount = status === "approved" ? amounts[approvedIndex++] : 0;
    const docStatus = (k: number) => (status === "submitted" ? (k === 0 ? "verified" : "pending") : status === "needs-info" && k === 0 ? "rejected" : "verified");
    const history = [{ at: `${submitted}T10:00:00`, by: `${g.firstName} ${g.lastName}`, text: "Application submitted" }];
    if (status === "needs-info") history.push({ at: `${addDays(submitted, 3)}T11:00:00`, by: recommender?.name ?? "Office", text: "Asked for a clearer income certificate" });
    const recommended = decided || (status === "under-review" && i % 3 === 0);
    return {
      id: `aid-${i + 1}`, schoolId, number: `FA-2025-${String(i + 1).padStart(3, "0")}`, familyId: f.id, studentIds: [...f.studentIds], guardianId: g.id, type,
      requestedPercent: type === "merit" ? 50 : i % 4 === 0 ? null : pick(ra, [25, 40, 50, 75, 100]), requestedAmount: i % 4 === 0 ? between(ra, 10, 60) * 1000 : null,
      reason: pick(ra, [
        "My husband lost his job at the factory this year and we are managing on my tailoring income.",
        "We have three children at the school and the fees are more than half our income.",
        "Her results are among the best in her class and we want her to continue here.",
        "The earthquake damaged our house and repairs took our savings.",
        "I am a widow and the only earning member of the family.",
      ]),
      householdInfo: { members, earningMembers: between(ra, 1, 2), incomeBand: g.incomeBand ?? (pick(ra, ["below-25k", "25k-50k", "50k-100k"]) as IncomeBand) },
      scoreOverrides: {}, specialCircumstances: type === "special-case" || ra() < 0.15,
      documents: rules.requiredDocuments.map((name, k) => ({ id: `doc-${i + 1}-${k}`, name, status: docStatus(k) })),
      status,
      reviewers: [
        ...(recommended && recommender ? [{ id: recommender.staffId, name: recommender.name, step: "recommend" as const, decision: status === "rejected" ? null : ("recommended" as const), at: `${addDays(submitted, 5)}T12:00:00` }] : []),
        ...(decided && approver ? [{ id: approver.staffId, name: approver.name, step: "approve" as const, decision: status === "approved" ? ("approved" as const) : ("rejected" as const), at: `${addDays(submitted, 9)}T12:00:00` }] : []),
      ],
      decision: status === "approved" ? { percent: Math.max(10, Math.min(100, Math.round(amount / 1000))), amount, validFrom: AID_YEAR.from, validTo: AID_YEAR.to, conditions: i % 3 === 0 ? ["Attendance above 85%"] : [] } : null,
      concessionId: null,
      history: decided ? [...history, { at: `${addDays(submitted, 9)}T12:00:00`, by: approver?.name ?? "Principal", text: status === "approved" ? `Approved: Rs ${amount.toLocaleString("en-IN")} a year` : "Not approved" }] : history,
      submittedAt: `${submitted}T10:00:00`,
    };
  });

  return { version: 0, staff, appointments, visitors, volunteers, shifts, aid, rules, reminded: new Set(), seq: 1000 };
}

const dateOf = (iso: string) => iso.slice(0, 10);

const store = createTenantStore("parent-tools", build);
export const toolsData = () => store.get();
export const resetParentTools = () => store.resetAll();
export function touchTools(data = store.get()) {
  data.version++;
}
export const nextToolId = (prefix: string, data = store.get()) => `${prefix}-${++data.seq}`;
