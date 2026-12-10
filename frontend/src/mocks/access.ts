/**
 * The school's login accounts, generated from the records other modules own
 * (teachers, students, guardians) plus the office staff, who have no module of
 * their own yet. "Today" is 26 Nov 2025.
 *
 * 2,748 accounts: 9 admins, 68 teachers, 24 staff, 1,245 students (1,203
 * current + 42 who have left) and 1,402 parents. 42 current students, 37
 * guardians, 2 teachers and 6 staff have no account yet.
 */
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { generateUsername, type StudentUsernameStyle } from "@/lib/auth/username";
import { stampTenant } from "@/lib/tenancy/guard";
import { principalContactId, seedProfile, seedScale, seedSection } from "@/mocks/schools";
import { between, pick, rngFor } from "@/mocks/students";
import type { AuditInput } from "@/services/auditService";
import type { AccountStatus, RoleAssignment } from "@/lib/access/evaluate";
import type { AccessAction, AccountType, LoginEvent, SecurityAlert, Session, SignInDay, User } from "@/types/access";
import { fullName, guardianById } from "@/services/parentsStore";

/* ── Facts the seed is built from ─────────────────────────────────────── */

export interface TeacherFact {
  id: string;
  name: string;
  phone: string;
  email: string;
  department: string;
  joinedOn: string;
  active: boolean;
  classTeacherOf: string | null;
  sectionIds: string[];
  subjectIds: string[];
}

export interface StudentFact {
  id: string;
  name: string;
  sectionId: string;
  roll: number;
  /** "8A" */
  label: string;
  guardianName: string;
  /** The other parent. */
  secondParentName: string;
  guardianPhone: string;
  admissionDate: string;
  hasProfile: boolean;
  admissionNo?: string;
}

export interface GuardianFact {
  /** The communication contact id. */
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  studentIds: string[];
}

export interface SeedFacts {
  teachers: TeacherFact[];
  students: StudentFact[];
  guardians: GuardianFact[];
  /** The school part of usernames ("sun"). */
  loginName: string;
  studentStyle: StudentUsernameStyle;
}

export interface StaffRecord {
  id: string;
  name: string;
  department: string;
  phone: string | null;
  email: string | null;
  joinedOn: string;
  active: boolean;
}

export interface AccessSeed {
  users: User[];
  staff: StaffRecord[];
  sessions: Session[];
  events: LoginEvent[];
  /** The 13 days before today (today is counted from the events). */
  history: SignInDay[];
  alerts: SecurityAlert[];
  audit: AuditInput<AccessAction>[];
  /** Records whose phone number is missing or unusable. */
  missingPhones: string[];
}

export const COUNTS = { admins: 9, teachers: 68, staff: 24, students: 1245, parents: 1402, total: 2748, activeToday: 1186, invited: 96, inactive: 38 } as const;
const PENDING = { students: 42, parentsWithTwo: 5, parentsWithOne: 32, teachers: 2, staff: 6 };
const NEW_THIS_MONTH = 42;
const CO_CLASS_TEACHERS = 6;
/** Minutes after midnight of today's two lockouts (the demo clock starts at 10:30). */
const LOCKED_AT = { parent: 10 * 60 + 27, staff: 10 * 60 + 29 };

const two = (n: number) => String(n).padStart(2, "0");
const stamp = (date: string, minutes: number) => `${date}T${two(Math.floor(minutes / 60))}:${two(minutes % 60)}:00`;
const day = (today: string, back: number) => isoDay(shift(parseIsoDay(today), { days: -back }));
const clean = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, "");

export const DEVICE_NAMES = ["Windows PC", "Android phone", "iPhone", "MacBook", "Android tablet"] as const;
export const BROWSERS: Record<(typeof DEVICE_NAMES)[number], string[]> = {
  "Windows PC": ["Chrome", "Edge", "Firefox"],
  "Android phone": ["School app", "Chrome"],
  iPhone: ["School app", "Safari"],
  MacBook: ["Safari", "Chrome"],
  "Android tablet": ["Chrome"],
};
export const PLACES = ["Lalitpur", "Kathmandu", "Lalitpur", "Bhaktapur", "Lalitpur"] as const;

type SeedAdmin = { id: string; name: string; email: string | null; roles: RoleAssignment[]; twoStep: boolean };

const manual = (...roleIds: string[]): RoleAssignment[] => roleIds.map((roleId) => ({ roleId, source: "manual" as const }));

/** Fixed identities the finance history and demos refer to. */
function adminsOf(): SeedAdmin[] {
  const p = seedProfile();
  const a = (id: string, name: string, roles: RoleAssignment[], twoStep = true, email: string | null = null): SeedAdmin => ({ id, name, roles, twoStep, email });
  if (p.pinned) {
    return [
      a("u-principal", "Dr. Ramesh Sharma", manual("school-admin", "principal"), true, "principal@sunrise.edu.np"),
      a("u-admin-2", "Prakash Adhikari", manual("school-admin")),
      a("u-principal-2", "Sunita Adhikari", manual("principal")),
      a("u-accountant-anita", "Anita Karki", manual("accountant")),
      a("u-accountant", "Sagar Shah", manual("accountant")),
      a("u-exam-1", "Meera Joshi", manual("exam-coordinator")),
      a("u-exam-2", "Rajan KC", manual("exam-coordinator")),
      a("u-exam-3", "Binita Gurung", [{ roleId: "exam-coordinator", source: "manual", validUntil: "2025-12-20" }]),
      a("u-cashier", "Anita K.", manual("cashier"), false),
    ];
  }
  if (p.empty) return [a(p.schoolAdmin.id, p.schoolAdmin.name, manual("school-admin"), true, p.schoolAdmin.email)];
  const uid = (role: string) => `u-${p.tag}-${role}`;
  return [
    a(p.principal.id, p.principal.name, manual("school-admin", "principal"), true, p.principal.email),
    a(p.schoolAdmin.id, p.schoolAdmin.name, manual("school-admin")),
    a(uid("principal-2"), p.admins[0], manual("principal")),
    a(p.accountant.id, p.accountant.name, manual("accountant")),
    a(uid("exam-1"), p.admins[1], manual("exam-coordinator")),
    a(uid("exam-3"), p.admins[2], [{ roleId: "exam-coordinator", source: "manual", validUntil: "2025-12-20" }]),
    a(p.cashier.id, p.cashier.name, manual("cashier"), false),
  ];
}

const STAFF_DEPARTMENTS = ["Front Office", "Library", "Accounts", "Transport", "IT Support", "Maintenance"];

export function createStaffRecords(): StaffRecord[] {
  const p = seedProfile();
  const list = p.officeStaff.map((name, i) => {
    const r = rngFor(`staff-${i}`);
    const [first, ...rest] = name.split(" ");
    return {
      id: `stf-${p.tag}${String(i + 1).padStart(3, "0")}`,
      name,
      department: STAFF_DEPARTMENTS[i % STAFF_DEPARTMENTS.length],
      phone: `98${between(r, 50_000_000, 59_999_999)}`,
      email: `${clean(first)}.${clean(rest.join(""))}@${p.domain}`,
      joinedOn: `${between(r, 2019, 2025)}-${two(between(r, 1, 10))}-${two(between(r, 1, 27))}`,
      active: true,
    };
  });
  stampTenant(list, p.schoolId);
  return list;
}

/** The family the "Parent" demo user belongs to: the best-documented siblings. */
export function demoFamily(guardians: GuardianFact[], students: Map<string, StudentFact>): GuardianFact | undefined {
  const families = guardians.filter((g) => g.studentIds.length > 1);
  const score = (g: GuardianFact) => {
    const kids = g.studentIds.map((id) => students.get(id));
    return kids.filter((k) => k?.hasProfile).length * 2 + Number(kids.some((k) => k?.sectionId === seedSection("c8-A")));
  };
  return [...families].sort((a, b) => score(b) - score(a))[0];
}

export function createAccessSeed(facts: SeedFacts, today: string): AccessSeed {
  const school = seedProfile();
  const ADMINS = adminsOf();
  /** Head-counts the design shows, shared out for other schools. */
  const share = (sunrise: number, min = 1) => (school.pinned ? sunrise : Math.max(min, seedScale(sunrise)));
  const waiting = {
    students: share(PENDING.students, 0), parentsWithTwo: share(PENDING.parentsWithTwo, 0), parentsWithOne: share(PENDING.parentsWithOne, 0),
    teachers: school.pinned ? PENDING.teachers : 0, staff: school.pinned ? PENDING.staff : 1,
  };
  const usernames = new Set<string>();
  const admissions = new Map(facts.students.map((s) => [s.id, s.admissionNo]));
  const username = (type: AccountType, name: string, recordId: string | null) => {
    const u = generateUsername({ name, type, school: facts.loginName, studentStyle: facts.studentStyle, admissionNo: recordId ? admissions.get(recordId) : null }, usernames);
    usernames.add(u);
    return u;
  };

  const account = (id: string, type: AccountType, name: string, patch: Partial<User>): User => ({
    id,
    type,
    name,
    username: username(type, name, patch.linkedRecord?.id ?? null),
    phone: null,
    email: null,
    avatar: null,
    status: "active",
    linkedRecord: { type: "none", id: null },
    childIds: [],
    roles: [],
    twoStepEnabled: false,
    lastLoginAt: null,
    createdAt: "2024-04-15T10:00:00",
    createdBy: { source: "auto", by: "Automation", rule: null },
    mustChangePassword: false,
    failedAttempts: 0,
    lockedUntil: null,
    readOnlyUntil: null,
    contactId: null,
    ...patch,
  });

  const created = (joined: string) => stamp(joined > "2025-10-01" ? "2025-09-20" : joined, 600);
  const auto = (rule: string) => ({ source: "auto" as const, by: "Automation", rule });

  /* ── Admins ─────────────────────────────────────────────────────────── */
  const admins = ADMINS.map((a, i) =>
    account(a.id, "admin", a.name, {
      roles: a.roles,
      twoStepEnabled: a.twoStep,
      phone: `98510000${two(i + 1)}`,
      email: a.email ?? `${clean(a.name.split(" ")[0])}.${clean(a.name.split(" ").slice(-1)[0])}.admin@${school.domain}`,
      createdAt: "2021-04-01T09:00:00",
      createdBy: { source: "manual", by: school.principal.name, rule: null },
      contactId: a.id === school.principal.id ? principalContactId() : a.id,
    }),
  );
  if (school.empty) return newSchoolAccess(admins, today, !!school.settled);

  /* ── Teachers: 66 of the 68 records, plus 2 former visiting teachers ── */
  const classTeachers = new Set(facts.teachers.filter((t) => t.classTeacherOf).map((t) => t.id));
  const withoutAccount = new Set(
    facts.teachers
      .filter((t) => t.active && !classTeachers.has(t.id))
      .sort((a, b) => b.joinedOn.localeCompare(a.joinedOn) || a.id.localeCompare(b.id))
      .slice(0, waiting.teachers)
      .map((t) => t.id),
  );
  // Six more class teachers share a section with the teacher of record.
  const coClass = facts.teachers.filter((t) => t.active && !classTeachers.has(t.id) && !withoutAccount.has(t.id) && t.sectionIds.length).slice(0, CO_CLASS_TEACHERS);
  const coIds = new Set(coClass.map((t) => t.id));
  const teachers = facts.teachers
    .filter((t) => !withoutAccount.has(t.id))
    .map((t, i) => {
      const roles: RoleAssignment[] = [{ roleId: "teacher", source: "auto" }];
      if (t.classTeacherOf) roles.push({ roleId: "class-teacher", source: "auto" });
      else if (coIds.has(t.id)) roles.push({ roleId: "class-teacher", source: "manual" });
      return account(`usr-${t.id}`, "teacher", t.name, {
        phone: t.phone,
        email: t.email,
        linkedRecord: { type: "teacher", id: t.id },
        roles,
        status: t.active ? "active" : "deactivated",
        twoStepEnabled: i % 5 < 2,
        createdAt: created(t.joinedOn),
        createdBy: auto("Teacher or staff added → account created"),
        contactId: t.id,
      });
    });
  for (const [i, name] of (school.pinned ? ["Nabaraj Sigdel", "Sunil Chaudhary"] : []).entries()) {
    teachers.push(
      account(`usr-former-t${i + 1}`, "teacher", name, {
        phone: `98600000${two(i + 1)}`,
        roles: [{ roleId: "teacher", source: "auto" }],
        status: "deactivated",
        createdAt: "2022-04-10T10:00:00",
        createdBy: auto("Teacher or staff added → account created"),
      }),
    );
  }

  /* ── Staff: 24 of 30 ────────────────────────────────────────────────── */
  const staffRecords = createStaffRecords();
  const staffId = (n: number) => `stf-${school.tag}${String(n).padStart(3, "0")}`;
  const staff = staffRecords.slice(0, staffRecords.length - waiting.staff).map((s) =>
    account(`usr-${s.id}`, "staff", s.name, {
      phone: s.phone,
      email: s.email,
      linkedRecord: { type: "staff", id: s.id },
      roles: [{ roleId: "staff", source: "auto" }, ...(s.id === staffId(2) ? [{ roleId: "office-admin", source: "manual" as const }] : [])],
      twoStepEnabled: s.id === staffId(2),
      createdAt: created(s.joinedOn),
      createdBy: auto("Teacher or staff added → account created"),
      contactId: s.id,
    }),
  );

  /* ── Who is still waiting for an account ────────────────────────────── */
  const studentById = new Map(facts.students.map((s) => [s.id, s]));
  const featured = new Set(Array.from({ length: 10 }, (_, i) => `stu-${school.tag}${String(i + 1).padStart(4, "0")}`));
  // The demo parent: siblings with full student profiles, one of them in Class 8A.
  const demoParent = demoFamily(facts.guardians, studentById);
  const eligible = (g: GuardianFact) => g.id !== demoParent?.id && g.name !== "Hari Karki" && g.studentIds.every((id) => !featured.has(id) && studentById.has(id));
  // Newest admissions first, students with a full profile before roster-only ones.
  const newness = (g: GuardianFact) => {
    const kids = g.studentIds.map((id) => studentById.get(id)!);
    return `${kids.some((k) => k.hasProfile) ? 1 : 0}${kids.map((k) => k.admissionDate).sort().pop()}`;
  };
  const byNewest = (size: number, take: number) =>
    facts.guardians
      .filter((g) => g.studentIds.length === size && eligible(g))
      .sort((a, b) => newness(b).localeCompare(newness(a)) || a.id.localeCompare(b.id))
      .slice(0, take);
  const pendingGuardians = [...byNewest(2, waiting.parentsWithTwo), ...byNewest(1, waiting.parentsWithOne)];
  const pendingGuardianIds = new Set(pendingGuardians.map((g) => g.id));
  const pendingStudents = new Set(pendingGuardians.flatMap((g) => g.studentIds));
  // Fewer sibling pairs than expected: take more single children so 42 students still wait.
  for (const g of facts.guardians) {
    if (pendingStudents.size >= waiting.students) break;
    if (pendingGuardianIds.has(g.id) || g.studentIds.length !== 1 || !eligible(g)) continue;
    pendingGuardianIds.add(g.id);
    pendingStudents.add(g.studentIds[0]);
  }

  /* ── Students ───────────────────────────────────────────────────────── */
  const guardianOf = new Map<string, GuardianFact>();
  for (const g of facts.guardians) for (const id of g.studentIds) guardianOf.set(id, g);
  const students = facts.students
    .filter((s) => !pendingStudents.has(s.id))
    .map((s) =>
      account(`usr-${s.id}`, "student", s.name, {
        phone: guardianOf.get(s.id)?.phone ?? s.guardianPhone,
        linkedRecord: { type: "student", id: s.id },
        roles: [{ roleId: "student", source: "auto" }],
        createdAt: created(s.admissionDate),
        createdBy: auto("Student admitted → account created"),
        contactId: s.id,
      }),
    );
  const formerCount = school.pinned ? COUNTS.students - students.length : 0;
  for (let i = 0; i < formerCount; i++) {
    const base = facts.students[(i * 29 + 11) % facts.students.length];
    const surname = base.name.split(" ").slice(-1)[0];
    const r = rngFor(`former-student-${i}`);
    students.push(
      account(`usr-former-s${i + 1}`, "student", `${pick(r, ["Ayush", "Sneha", "Bibek", "Riya", "Saurav", "Pooja"])} ${surname}`, {
        linkedRecord: { type: "student", id: `former-${i + 1}` },
        roles: [{ roleId: "student", source: "auto" }],
        status: "deactivated",
        createdAt: "2022-04-12T10:00:00",
        createdBy: auto("Student admitted → account created"),
        lastLoginAt: stamp(`2025-0${1 + (i % 6)}-1${i % 9}`, 900),
      }),
    );
  }

  /* ── Parents: one account per phone number, then second guardians ───── */
  const parentAccount = (id: string, name: string, phone: string | null, email: string | null, childIds: string[], joined: string, contactId: string, recordId: string) =>
    account(id, "parent", name, {
      phone,
      email,
      linkedRecord: { type: "guardian", id: recordId },
      childIds,
      roles: [{ roleId: "parent", source: "auto" }],
      createdAt: created(joined),
      createdBy: auto("Guardian phone added → parent account created or linked"),
      contactId,
    });
  const primaries = facts.guardians.filter((g) => !pendingGuardianIds.has(g.id));
  const joinedOf = (ids: string[]) => ids.map((id) => studentById.get(id)?.admissionDate ?? "2024-04-01").sort()[0];
  const parents = primaries.map((g) => parentAccount(`usr-${g.id}`, g.name, g.phone, g.email, [...g.studentIds], joinedOf(g.studentIds), g.id, g.id));
  const demoFirst = demoParent?.studentIds[0];
  for (const g of primaries) {
    if (!school.pinned || parents.length >= COUNTS.parents) break;
    const kid = studentById.get(g.studentIds[0]);
    if (!kid || kid.id === demoFirst || kid.secondParentName === g.name) continue;
    // The family's other parent, from the parents store (single-parent families have none).
    const id = `par2-${kid.id}`;
    const second = guardianById(id);
    if (!second) continue;
    const phone = (second.phones.find((p) => p.isPrimary) ?? second.phones[0])?.number.replace(/^\+977/, "") ?? null;
    parents.push(parentAccount(`usr-${id}`, fullName(second), phone, second.email ?? null, [...g.studentIds], joinedOf(g.studentIds), id, id));
  }

  // One family's number is also used at another school: it can't sign either in.
  if (school.sharedPhone && parents[0]) parents[0].phone = school.sharedPhone;
  const users = [...admins, ...teachers, ...staff, ...students, ...parents];

  /* ── Statuses and sign-ins ──────────────────────────────────────────── */
  const protectedIds = new Set<string>([...admins.map((a) => a.id), `usr-${demoParent?.id}`, ...teachers.filter((t) => t.roles.some((r) => r.roleId === "class-teacher")).map((t) => t.id)]);
  const lockedParent = parents.find((p) => p.name === "Hari Karki") ?? parents[17];
  const lockedStaff = staff.find((s) => s.linkedRecord.id === staffId(3))!;
  // The fifth plain teacher stays active: the "Teacher" demo user.
  const demoTeacher = teachers.find((t) => t.status === "active" && t.roles.length === 1);
  if (demoTeacher) protectedIds.add(demoTeacher.id);
  protectedIds.add(lockedParent.id);
  protectedIds.add(lockedStaff.id);

  /** `n` accounts of a pool that are still plain active, spread evenly. */
  const choose = (pool: User[], n: number, key: string) =>
    pool
      .filter((u) => u.status === "active" && !protectedIds.has(u.id))
      .map((u) => ({ u, k: rngFor(`${key}-${u.id}`)() }))
      .sort((a, b) => a.k - b.k)
      .slice(0, n)
      .map((x) => x.u);

  const invited = [...choose(parents, share(60), "invite"), ...choose(students, share(30), "invite"), ...choose(teachers, share(2), "invite"), ...choose(staff, share(4), "invite")];
  invited.forEach((u, i) => {
    u.status = "invited";
    u.mustChangePassword = true;
    // 42 were created this month; some of them long enough ago for a reminder.
    u.createdAt = stamp(i < NEW_THIS_MONTH ? day(today, 1 + (i % 24)) : day(today, 28 + (i % 25)), 600 + (i % 200));
  });
  for (const u of [...choose(parents, share(25), "idle"), ...choose(students, share(8), "idle"), ...choose(staff, share(3, 0), "idle"), ...choose(teachers, share(2, 0), "idle")]) {
    u.status = "inactive";
    u.lastLoginAt = stamp(day(today, 91 + Math.floor(rngFor(`gone-${u.id}`)() * 120)), 560);
  }
  for (const [u, minutes] of [[lockedParent, LOCKED_AT.parent], [lockedStaff, LOCKED_AT.staff]] as const) {
    u.status = "locked";
    u.failedAttempts = 5;
    u.lockedUntil = stamp(today, minutes + 15);
    u.lastLoginAt = stamp(day(today, 2), 1100);
  }

  const active = users.filter((u) => u.status === "active");
  const order = active
    .map((u) => ({ u, k: protectedIds.has(u.id) ? -1 : u.type === "teacher" || u.type === "staff" ? rngFor(`today-${u.id}`)() * 0.4 : rngFor(`today-${u.id}`)() }))
    .sort((a, b) => a.k - b.k);
  const events: LoginEvent[] = [];
  order.forEach(({ u }, i) => {
    const r = rngFor(`login-${u.id}`);
    if (i < share(COUNTS.activeToday)) {
      // Signed in between 6:00 and 10:29 this morning.
      const minutes = 360 + Math.floor(r() * 269);
      u.lastLoginAt = stamp(today, minutes);
      const device = pick(r, u.type === "parent" || u.type === "student" ? (["Android phone", "Android phone", "iPhone"] as const) : DEVICE_NAMES);
      events.push({ id: `ev-${u.id}`, userId: u.id, at: u.lastLoginAt, success: true, reason: null, device, location: pick(r, PLACES) });
    } else {
      u.lastLoginAt = stamp(day(today, 1 + Math.floor(r() * r() * 55)), 360 + Math.floor(r() * 800));
    }
    if (u.createdAt.slice(0, 10) >= "2025-11-01") u.createdAt = "2025-09-18T10:00:00";
  });

  /* Failed sign-ins today: 14 across three accounts. */
  const third = choose(parents, 1, "third")[0];
  third.failedAttempts = 4;
  const wrong = (u: User, count: number, from: number) => {
    for (let i = 0; i < count; i++) events.push({ id: `ev-fail-${u.id}-${i}`, userId: u.id, at: stamp(today, from + i), success: false, reason: i === 4 ? "Wrong password · account locked" : "Wrong password", device: "Android phone", location: "Kathmandu" });
  };
  wrong(lockedParent, 5, LOCKED_AT.parent - 4);
  wrong(lockedStaff, 5, LOCKED_AT.staff - 4);
  wrong(third, 4, 8 * 60 + 12);

  const history: SignInDay[] = Array.from({ length: 13 }, (_, i) => {
    const date = day(today, 13 - i);
    const weekday = parseIsoDay(date).getDay();
    const r = rngFor(`signins-${date}`);
    const success = seedScale(weekday === 6 ? between(r, 340, 420) : between(r, 1090, 1230));
    return { date, label: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][weekday], success, failed: seedScale(weekday === 6 ? between(r, 2, 6) : between(r, 6, 19)) };
  });

  /* ── Sessions ───────────────────────────────────────────────────────── */
  const sessionUsers = [
    ...users.filter((u) => u.type === "admin" || (u.type === "teacher" && u.status === "active")),
    ...staff.filter((u) => u.status === "active"),
    ...parents.filter((u) => u.status === "active").slice(0, 40),
  ].filter((u) => u.lastLoginAt?.startsWith(today));
  const sessions: Session[] = sessionUsers.flatMap((u, i) => {
    const r = rngFor(`session-${u.id}`);
    const count = u.type === "admin" ? 2 : i % 6 === 0 ? 2 : 1;
    return Array.from({ length: count }, (_, k) => {
      const device = k === 0 ? (events.find((e) => e.userId === u.id)?.device as (typeof DEVICE_NAMES)[number]) ?? "Windows PC" : pick(r, ["Android phone", "iPhone"] as const);
      return { id: `ses-${u.id}-${k}`, userId: u.id, device, browser: pick(r, BROWSERS[device]), location: pick(r, PLACES), ip: `192.168.${between(r, 1, 3)}.${between(r, 10, 240)}`, lastActive: k === 0 ? stamp(today, between(r, 590, 629)) : stamp(day(today, 1), between(r, 600, 1200)) };
    });
  });

  /* ── Alerts ─────────────────────────────────────────────────────────── */
  const travelling = teachers.find((t) => t.status === "active" && t.lastLoginAt?.startsWith(today) && !protectedIds.has(t.id)) ?? teachers[0];
  const nightOwl = staff.find((s) => s.status === "active" && s.id !== lockedStaff.id)!;
  const idle = users.filter((u) => u.status === "inactive").length;
  const alerts: SecurityAlert[] = [
    { id: "al-1", kind: "failed-attempts", userId: lockedStaff.id, title: `${lockedStaff.name}: 5 wrong passwords`, detail: "Account locked for 15 minutes", at: stamp(today, LOCKED_AT.staff), resolved: false },
    { id: "al-2", kind: "failed-attempts", userId: lockedParent.id, title: `${lockedParent.name}: 5 wrong passwords`, detail: "Account locked for 15 minutes", at: stamp(today, LOCKED_AT.parent), resolved: false },
    { id: "al-3", kind: "new-device", userId: travelling.id, title: `${travelling.name} signed in on a new device`, detail: "MacBook · Pokhara", at: stamp(today, 8 * 60 + 35), resolved: false },
    { id: "al-4", kind: "outside-hours", userId: nightOwl.id, title: `${nightOwl.name} signed in outside allowed hours`, detail: "11:42 PM · allowed 6:00 AM – 8:00 PM", at: stamp(day(today, 1), 23 * 60 + 42), resolved: false },
    { id: "al-5", kind: "inactive", userId: null, title: `${idle} accounts haven't signed in for 90 days`, detail: "Review and deactivate the ones nobody needs", at: stamp(today, 6 * 60), resolved: false },
  ];

  /* ── Audit history ──────────────────────────────────────────────────── */
  const head = { id: school.principal.id, name: school.principal.name, role: "school-admin" };
  const officer = staffRecords[1];
  const office = { id: `usr-${officer.id}`, name: officer.name, role: "office-admin" };
  const temporary = ADMINS.find((a) => a.roles.some((r) => r.validUntil))!;
  const log = (back: number, minutes: number, e: Omit<AuditInput<AccessAction>, "at">): AuditInput<AccessAction> => ({ ...e, at: stamp(day(today, back), minutes) });
  const newcomers = invited.slice(0, 8);
  const audit: AuditInput<AccessAction>[] = [
    ...newcomers.map((u, i) => log(1 + i, 600 + i * 7, { module: "users", action: "created", item: `Account created for ${u.name}`, auto: true, rule: u.type === "parent" ? "Guardian phone added → parent account created or linked" : "Student admitted → account created", targets: [u.id] })),
    log(13, 615, { module: "roles", action: "permissions-changed", item: "Teachers can now enter marks", before: "View", after: "View, Create, Edit", actor: head, targets: ["teacher"] }),
    log(11, 700, { module: "roles", action: "created", item: "Role “Cashier” created from Staff", actor: head, targets: ["cashier"] }),
    log(10, 705, { module: "roles", action: "permissions-changed", item: "Cashiers can now collect fees", before: null, after: "Collect fees", actor: head, targets: ["cashier"] }),
    log(9, 640, { module: "roles", action: "permissions-changed", item: "Class Teachers can now approve leave requests", before: null, after: "Approve leave requests", actor: head, targets: ["class-teacher"] }),
    log(8, 660, { module: "users", action: "role-added", item: `${temporary.name} made Exam Coordinator until 20 Dec 2025`, after: "Exam Coordinator (temporary)", actor: head, targets: [temporary.id, "exam-coordinator"] }),
    log(7, 600, { module: "security", action: "rules-changed", item: "Sign-out after inactivity", before: "60 minutes", after: "30 minutes", actor: head }),
    log(6, 900, { module: "users", action: "password-reset", item: `Password reset link sent to ${staff[4 % staff.length].name}`, actor: office, targets: [staff[4 % staff.length].id] }),
    log(5, 720, { module: "users", action: "login-sent", item: `Login details sent to ${parents[3].name}`, actor: office, targets: [parents[3].id] }),
    ...(school.pinned ? [log(4, 1000, { module: "users", action: "deactivated", item: "Nabaraj Sigdel's account deactivated", before: "Active", after: "Deactivated", auto: true, rule: "Staff exited → account deactivated", targets: ["usr-former-t1"] })] : []),
    log(3, 660, { module: "users", action: "role-added", item: `Office Admin role given to ${office.name}`, after: "Office Admin", actor: head, targets: [office.id, "office-admin"] }),
    log(2, 800, { module: "users", action: "exported", item: `User list exported (${users.length.toLocaleString("en-US")} accounts)`, actor: head }),
    log(1, 23 * 60 + 42, { module: "security", action: "flagged", item: `${nightOwl.name} signed in outside allowed hours`, auto: true, rule: "Sign-in outside allowed hours → alert", targets: [nightOwl.id] }),
    log(0, 6 * 60, { module: "security", action: "flagged", item: `${idle} accounts flagged as inactive`, auto: true, rule: "No sign-in for too long → flagged inactive" }),
    log(0, LOCKED_AT.parent, { module: "security", action: "locked", item: `${lockedParent.name}'s account locked after 5 wrong passwords`, before: "Active", after: "Locked", auto: true, rule: "Too many wrong passwords → locked", targets: [lockedParent.id] }),
    log(0, LOCKED_AT.staff, { module: "security", action: "locked", item: `${lockedStaff.name}'s account locked after 5 wrong passwords`, before: "Active", after: "Locked", auto: true, rule: "Too many wrong passwords → locked", targets: [lockedStaff.id] }),
  ];
  audit.sort((a, b) => a.at!.localeCompare(b.at!));

  const kids = [...pendingStudents];
  return {
    users,
    staff: staffRecords,
    sessions,
    events,
    history,
    alerts,
    audit,
    missingPhones: [kids[3], kids[17], pendingGuardians[6]?.id, pendingGuardians[20]?.id, staffRecords[staffRecords.length - 2].id].filter(Boolean) as string[],
  };
}

/** The account status in words, for exports. */
/** A school just created from the platform: only its School Admin, invited. */
function newSchoolAccess(admins: User[], today: string, settled: boolean): AccessSeed {
  for (const u of admins) {
    Object.assign(u, (settled ? { status: "active", mustChangePassword: false, lastLoginAt: stamp(day(today, 5), 560) } : { status: "invited", mustChangePassword: true, createdAt: stamp(today, 600) }) satisfies Partial<User>);
  }
  const history: SignInDay[] = Array.from({ length: 13 }, (_, i) => {
    const date = day(today, 13 - i);
    return { date, label: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][parseIsoDay(date).getDay()], success: 0, failed: 0 };
  });
  return { users: admins, staff: [], sessions: [], events: [], history, alerts: [], audit: [], missingPhones: [] };
}

export const STATUS_WORD: Record<AccountStatus, string> = { active: "Active", invited: "Not activated", locked: "Locked", inactive: "Inactive", deactivated: "Deactivated" };
