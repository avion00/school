/**
 * Help & support. Every school has one help desk: students, parents,
 * teachers, staff and visitors (admission inquiries) ask it for help, and the
 * school's office answers. Anything the school can't fix — or its own
 * questions about the software and plan — goes to platform support, which can
 * answer any school's request.
 */
import { CATEGORY, dueFrom, isOpen, isOverdue, PRIORITY } from "@/lib/support/meta";
import { currentSchoolId, withTenant } from "@/lib/tenancy/context";
import { createTenantStore } from "@/lib/tenancy/tenantStore";
import { between, pick, rngFor } from "@/mocks/students";
import { currentSubject } from "@/services/accessSession";
import { db as accessDb, studentRecord } from "@/services/accessStore";
import { auditService } from "@/services/auditService";
import { mockRequest, platformRequest, ServiceError } from "@/services/source";
import { getMockSession, identityById, platformUserOf } from "@/services/platform/authSession";
import { findSchool, platformState, schools } from "@/services/platform/platformStore";
import { platformAudit } from "@/services/platform/platformAudit";
import type { User } from "@/types/access";
import type {
  NewTicketInput,
  SupportAgent,
  SupportAuthor,
  SupportCategory,
  SupportMessage,
  SupportPerson,
  SupportPriority,
  SupportRole,
  SupportStats,
  SupportStatus,
  SupportTicket,
  SupportTicketRow,
} from "@/types/support";

/* ── Seed ─────────────────────────────────────────────────────────────── */

interface Script {
  subject: string;
  body: string;
  category: SupportCategory;
  priority: SupportPriority;
  /** The desk's first answer. */
  reply?: string;
  /** The requester's follow-up. */
  followUp?: string;
  resolution?: string;
  channel?: SupportTicket["channel"];
}

const SCRIPTS: Record<Exclude<SupportRole, "staff">, Script[]> = {
  student: [
    { subject: "Can't see my Term 2 marks", body: "My Term 2 results show \"Not published\" but my friends in the same class can see theirs.", category: "exams", priority: "normal", reply: "Thanks for telling us. Your Science practical mark was missing, so the result was held back. The teacher is adding it today.", followUp: "Okay, thank you!", resolution: "Missing practical mark entered; result published." },
    { subject: "Marked absent on Monday but I was present", body: "I was in class for all periods on Monday but the app shows me absent in Period 1.", category: "attendance", priority: "normal", reply: "We checked with your class teacher — you arrived during assembly and were marked before you came in. It's corrected now.", resolution: "Attendance corrected to Present." },
    { subject: "Forgot my app password", body: "I can't sign in to the student app. I tried resetting but I don't get the code.", category: "account", priority: "high", reply: "Your account was locked after too many tries. I've unlocked it and sent a new temporary password to your parent's phone.", resolution: "Account unlocked, temporary password sent." },
    { subject: "School bus didn't stop at my stop", body: "Route 4 didn't stop at Baneshwor Chowk this morning, so I had to come by myself.", category: "transport", priority: "high", reply: "Sorry about this. The driver was new on the route. Transport has added the stop to his list again." },
    { subject: "Need a character certificate", body: "I need a character certificate for a scholarship application by next Friday.", category: "academic", priority: "low", reply: "Your certificate is ready. Please collect it from the front office after 2 PM.", followUp: "Collected it, thanks.", resolution: "Certificate issued." },
    { subject: "Library fine looks wrong", body: "My library account says I owe Rs 150 but I returned the book on time.", category: "fees", priority: "low" },
    { subject: "Homework not showing in the app", body: "My English homework for this week isn't in the app, but the teacher said she posted it.", category: "academic", priority: "normal" },
  ],
  parent: [
    { subject: "Fee receipt for November not received", body: "I paid the November fee through the bank on the 3rd but haven't received a receipt yet.", category: "fees", priority: "normal", reply: "We've matched your bank deposit. The receipt is now in the app under Fees → Receipts.", followUp: "Got it. Thank you.", resolution: "Payment matched, receipt issued." },
    { subject: "Sibling discount not applied", body: "Both my children study here but the second child's bill doesn't show the sibling discount.", category: "fees", priority: "normal", reply: "You're right — the two records weren't linked. Accounts has linked them and the discount will show on the next bill." },
    { subject: "Leave for a family wedding", body: "My child will be away for 3 days next week for a family wedding. Please mark this as leave.", category: "attendance", priority: "low", reply: "Leave recorded for the 3 days. Have a lovely wedding!", resolution: "Leave approved by class teacher." },
    { subject: "Concern about bullying", body: "My child says some older students have been teasing him at lunch every day this week. He doesn't want to come to school.", category: "complaint", priority: "urgent", reply: "Thank you for trusting us with this. The counsellor will meet your child tomorrow morning and we'll call you after.", followUp: "Thank you. Please keep me updated." },
    { subject: "Can't sign in to the parent app", body: "The app says my phone number isn't registered.", category: "account", priority: "high", reply: "Your number was saved with an extra digit. It's fixed — please try signing in again.", resolution: "Phone number corrected." },
    { subject: "Report card not showing", body: "The report card for Term 1 isn't opening — it just shows a blank page.", category: "exams", priority: "normal" },
    { subject: "Bus timing changed without notice", body: "The pick-up time moved 15 minutes earlier today and nobody told us.", category: "transport", priority: "normal" },
    { subject: "Homework load in Class 6", body: "My daughter is spending 3–4 hours on homework every night. Is this expected?", category: "academic", priority: "low" },
  ],
  teacher: [
    { subject: "Projector in Room 204 not working", body: "The projector turns on but shows no input from the laptop.", category: "technical", priority: "high", reply: "IT replaced the HDMI cable. Please check it in your next class.", followUp: "Working now, thanks.", resolution: "Cable replaced." },
    { subject: "November salary slip missing", body: "I can't find my November salary slip in the app.", category: "leave-payroll", priority: "normal", reply: "Slips are published on the 15th. Yours will be there then." },
    { subject: "Timetable clash on Tuesday P3", body: "I'm scheduled in both 9A and 10B in Period 3 on Tuesday.", category: "timetable", priority: "high", reply: "Thanks — the timetable coordinator moved 10B to Period 5.", resolution: "Lesson moved, clash cleared." },
    { subject: "Can't enter marks for 9B", body: "The marks entry page for 9B Science says I don't have access.", category: "exams", priority: "high" },
    { subject: "Leave request stuck as pending", body: "I applied for sick leave three days ago and it still shows pending.", category: "leave-payroll", priority: "normal" },
    { subject: "Need a new whiteboard marker set", body: "Room 106 has run out of markers.", category: "other", priority: "low", reply: "A new set is on your desk.", resolution: "Supplied." },
  ],
  admin: [
    { subject: "SMS credits used faster than expected", body: "We sent about 1,200 messages this month but 1,900 credits were used.", category: "billing", priority: "normal", reply: "Messages in Nepali use two credits each. 680 of yours were in Nepali, which explains the difference. We've sent a breakdown by email.", resolution: "Explained: Unicode messages use two credits." },
    { subject: "Student import fails at row 214", body: "Importing 300 new students stops at row 214 with \"Invalid date\".", category: "technical", priority: "high", reply: "Row 214 has a date in BS written as 2081/13/02 — month 13 doesn't exist. Fix that row and import again.", followUp: "That was it. All imported." },
    { subject: "Need two more admin seats", body: "We're adding a vice principal and an accounts officer. Can we get two more admin seats?", category: "billing", priority: "low" },
    { subject: "Report card layout cut off when printed", body: "The last subject row is cut off when we print report cards on A4.", category: "technical", priority: "normal" },
  ],
  visitor: [
    { subject: "Admission inquiry for Grade 6", body: "We're moving to the area in March. Are there seats in Grade 6 for next year, and what are the fees?", category: "admission", priority: "normal", channel: "website", reply: "Yes, we have seats in Grade 6. I've emailed the fee structure and admission dates. You're welcome to visit any weekday 10 AM–2 PM.", followUp: "Thank you! We'll visit on Sunday." },
    { subject: "Nursery admission for next session", body: "When does nursery admission open, and is there an entrance test?", category: "admission", priority: "normal", channel: "phone", reply: "Forms open on 1 Magh. There's no test for nursery — just a short meeting with the child.", resolution: "Dates and process shared." },
    { subject: "Transfer from another school (Class 8)", body: "My son is in Class 8 at another school. Can he transfer mid-year?", category: "admission", priority: "high", channel: "walk-in" },
    { subject: "Scholarship availability", body: "Do you offer scholarships for students with good results?", category: "admission", priority: "low", channel: "email" },
    { subject: "School tour appointment", body: "Can we book a school tour for this Friday?", category: "admission", priority: "normal", channel: "phone" },
  ],
};

const VISITORS = ["Kiran Adhikari", "Sunita Basnet", "Prakash Joshi", "Rekha Maharjan", "Bimal K.C.", "Anita Rai", "Dinesh Pokharel", "Sabina Tamang"];
const DAY = 86_400_000;

interface SupportState {
  tickets: SupportTicket[];
  seq: number;
  /** Requesters whose own demo requests were added. */
  seeded: Set<string>;
}

const usersOf = (type: User["type"]) => accessDb().users.filter((u) => u.type === type && u.status !== "deactivated");

function personOf(user: User): SupportPerson {
  const role: SupportRole = user.type === "admin" ? "admin" : user.type === "staff" ? "staff" : user.type;
  let detail: string | undefined;
  if (user.type === "student" && user.linkedRecord.id) {
    const s = studentRecord(user.linkedRecord.id);
    if (s) detail = `Class ${s.label} · Roll ${s.roll}`;
  } else if (user.type === "parent") {
    const kids = user.childIds.map((id) => studentRecord(id)).filter(Boolean);
    if (kids.length) detail = `Parent of ${kids.map((k) => `${k!.name.split(" ")[0]} (${k!.label})`).join(", ")}`;
  } else if (user.type === "teacher") detail = "Teacher";
  return { id: user.id, name: user.name, role, photoUrl: user.avatar, phone: user.phone, email: user.email, detail };
}

function childLabel(user: User): string | null {
  const kid = user.childIds.map((id) => studentRecord(id)).find(Boolean);
  return kid ? `${kid.name} · ${kid.label}` : null;
}

const deskAgents = (): SupportAgent[] => {
  const admins = usersOf("admin").slice(0, 3).map((u) => ({ id: u.id, name: u.name, team: "Front office", photoUrl: u.avatar }));
  const staff = usersOf("staff").slice(0, 3).map((u, i) => ({ id: u.id, name: u.name, team: ["Accounts", "IT", "Transport"][i] ?? "Office", photoUrl: u.avatar }));
  return [...admins, ...staff];
};

const PLATFORM_TEAM = "Platform support";

function platformAgents(): SupportAgent[] {
  const state = platformState();
  return state.platformUsers
    .filter((u) => u.status === "active")
    .map((u) => ({ id: u.identityId, name: state.identities.find((i) => i.id === u.identityId)?.name ?? "Support", team: PLATFORM_TEAM }))
    .slice(0, 6);
}

/** Builds one ticket from a script, at an age, with a plausible history. */
function fromScript(state: SupportState, rand: () => number, script: Script, requester: SupportPerson, ageDays: number, opts: { desk?: "school" | "platform"; about?: string | null; agents: SupportAgent[] }): SupportTicket {
  const now = Date.now();
  const created = new Date(now - ageDays * DAY - between(rand, 0, 8) * 3_600_000);
  const at = (minutes: number) => new Date(Math.min(now - 60_000, created.getTime() + minutes * 60_000)).toISOString();
  const desk = opts.desk ?? "school";
  const agent = opts.agents.length ? pick(rand, opts.agents) : null;
  const deskSide: SupportAuthor["side"] = desk === "platform" ? "platform" : "school";
  const requesterAuthor: SupportAuthor = { id: requester.id, name: requester.name, side: "requester" };
  const messages: SupportMessage[] = [{ id: `m${++state.seq}`, at: created.toISOString(), author: requesterAuthor, body: script.body }];

  let status: SupportStatus = "open";
  let firstResponseAt: string | null = null;
  let resolvedAt: string | null = null;
  const responseMinutes = between(rand, 12, ageDays > 1 ? 300 : 90);

  if (script.reply && agent) {
    firstResponseAt = at(responseMinutes);
    messages.push({ id: `m${++state.seq}`, at: firstResponseAt, author: { id: agent.id, name: agent.name, side: deskSide }, body: script.reply });
    status = "in-progress";
    if (script.followUp) messages.push({ id: `m${++state.seq}`, at: at(responseMinutes + between(rand, 20, 240)), author: requesterAuthor, body: script.followUp });
    if (script.resolution && ageDays >= 1) {
      resolvedAt = at(responseMinutes + between(rand, 300, 1400));
      status = ageDays > 6 ? "closed" : "resolved";
      messages.push({ id: `m${++state.seq}`, at: resolvedAt, author: { id: agent.id, name: agent.name, side: deskSide }, body: `Marked as resolved: ${script.resolution}`, system: true });
    } else if (!script.followUp && rand() < 0.5) status = "waiting";
  }
  if (!script.reply && rand() < 0.35 && agent && requester.role !== "visitor") {
    messages.push({ id: `m${++state.seq}`, at: at(between(rand, 10, 120)), author: { id: agent.id, name: agent.name, side: deskSide }, body: "Checked the records — following up with the class teacher before replying.", internal: true });
  }
  const updatedAt = messages[messages.length - 1].at;
  const assigned = status !== "open" || rand() < 0.4;
  return {
    id: `${desk === "platform" ? "ps" : "hd"}-${state.seq}-${hashOf(script.subject + requester.id)}`,
    number: "",
    schoolId: currentSchoolId(),
    subject: script.subject,
    category: script.category,
    priority: script.priority,
    status,
    desk,
    escalated: false,
    requester,
    channel: script.channel ?? (requester.role === "visitor" ? "phone" : "portal"),
    about: opts.about ?? null,
    assignee: assigned && agent ? { id: agent.id, name: agent.name } : null,
    createdAt: created.toISOString(),
    updatedAt,
    firstResponseAt,
    resolvedAt,
    dueAt: dueFrom(created.toISOString(), script.priority),
    rating: status === "closed" || (status === "resolved" && rand() < 0.6) ? between(rand, 3, 5) : null,
    resolution: resolvedAt ? (script.resolution ?? null) : null,
    messages,
  };
}

function hashOf(text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36).slice(0, 5);
}

function number(state: SupportState, t: SupportTicket) {
  return `${t.desk === "platform" ? "PS" : "HD"}-${1000 + state.tickets.filter((x) => x.desk === t.desk).length + 1}`;
}

function add(state: SupportState, t: SupportTicket) {
  t.number = number(state, t);
  state.tickets.push(t);
}

const store = createTenantStore<SupportState>("support", () => {
  const state: SupportState = { tickets: [], seq: 0, seeded: new Set() };
  const rand = rngFor("support");
  const agents = deskAgents();
  const groups: [SupportRole, User[]][] = [
    ["student", usersOf("student")],
    ["parent", usersOf("parent")],
    ["teacher", usersOf("teacher")],
  ];
  const seeds: { script: Script; person: SupportPerson; about: string | null; desk?: "platform" }[] = [];
  for (const [role, users] of groups) {
    if (!users.length) continue;
    for (const script of SCRIPTS[role as "student" | "parent" | "teacher"]) {
      const user = pick(rand, users);
      seeds.push({ script, person: personOf(user), about: role === "parent" ? childLabel(user) : null });
    }
  }
  for (const [i, script] of SCRIPTS.visitor.entries()) {
    const name = VISITORS[i % VISITORS.length];
    seeds.push({ script, person: { id: `visitor-${i}`, name, role: "visitor", phone: `+97798${between(rand, 10000000, 99999999)}`, email: `${name.split(" ")[0].toLowerCase()}@example.com`, detail: "Prospective parent" }, about: null });
  }
  const admin = usersOf("admin")[0];
  if (admin) for (const script of SCRIPTS.admin) seeds.push({ script, person: personOf(admin), about: null, desk: "platform" });

  // Oldest first so numbers count up with time.
  const aged = seeds.map((s) => ({ ...s, age: s.script.resolution ? between(rand, 1, 20) + rand() : rand() * (s.script.reply ? 4 : 1.6) })).sort((a, b) => b.age - a.age);
  const pAgents = platformAgents();
  for (const s of aged) add(state, fromScript(state, rand, s.script, s.person, s.age, { desk: s.desk, about: s.about, agents: s.desk === "platform" ? pAgents : agents }));

  // One teacher problem the school couldn't fix, now with platform support.
  const stuck = state.tickets.find((t) => t.subject === "Can't enter marks for 9B");
  if (stuck) escalateInPlace(state, stuck, agents[0] ?? { id: "office", name: "School office", team: "" }, "Teacher has the right role but marks entry still refuses. Looks like a permissions bug.", stuck.createdAt);
  return state;
});

function escalateInPlace(state: SupportState, t: SupportTicket, by: { id: string; name: string }, note: string, after: string) {
  const at = new Date(Math.min(Date.now() - 60_000, new Date(after).getTime() + 3 * 3_600_000)).toISOString();
  t.desk = "platform";
  t.escalated = true;
  t.status = "open";
  t.assignee = null;
  t.priority = t.priority === "low" || t.priority === "normal" ? "high" : t.priority;
  t.dueAt = dueFrom(at, t.priority);
  t.messages.push({ id: `m${++state.seq}`, at, author: { id: by.id, name: by.name, side: "school" }, body: `Sent to platform support: ${note}`, system: true });
  t.updatedAt = at;
}

/* ── Views ────────────────────────────────────────────────────────────── */

const schoolName = (id: string) => findSchool(id)?.name ?? "School";

function rowOf(t: SupportTicket, forRequester = false): SupportTicketRow {
  const visible = forRequester ? t.messages.filter((m) => !m.internal) : t.messages;
  const last = [...visible].reverse().find((m) => !m.system && !m.internal) ?? visible[visible.length - 1];
  const { messages: _messages, ...rest } = t;
  void _messages;
  return {
    ...rest,
    schoolName: schoolName(t.schoolId),
    lastMessage: last?.body ?? "",
    lastFrom: last?.author.side ?? "requester",
    replies: visible.filter((m) => !m.system && m.author.side !== "requester").length,
    overdue: isOverdue(t),
    awaitingReply: isOpen(t.status) && last?.author.side === "requester",
  };
}

function statsOf(tickets: SupportTicket[]): SupportStats {
  const now = Date.now();
  const open = tickets.filter((t) => isOpen(t.status));
  const month = tickets.filter((t) => now - new Date(t.createdAt).getTime() < 30 * DAY);
  const responded = month.filter((t) => t.firstResponseAt);
  const rated = month.filter((t) => t.rating != null);
  const byRole = { student: 0, parent: 0, teacher: 0, staff: 0, admin: 0, visitor: 0 } as Record<SupportRole, number>;
  for (const t of open) byRole[t.requester.role]++;
  const cats = new Map<SupportCategory, number>();
  for (const t of open) cats.set(t.category, (cats.get(t.category) ?? 0) + 1);
  const trend = Array.from({ length: 14 }, (_, i) => {
    const end = now - (13 - i) * DAY;
    return tickets.filter((t) => {
      const c = new Date(t.createdAt).getTime();
      return c <= end && c > end - DAY;
    }).length;
  });
  return {
    open: open.length,
    unassigned: open.filter((t) => !t.assignee).length,
    overdue: open.filter((t) => isOverdue(t, now)).length,
    urgent: open.filter((t) => t.priority === "urgent").length,
    resolvedThisWeek: tickets.filter((t) => t.resolvedAt && now - new Date(t.resolvedAt).getTime() < 7 * DAY).length,
    avgFirstResponse: responded.length ? responded.reduce((s, t) => s + (new Date(t.firstResponseAt!).getTime() - new Date(t.createdAt).getTime()) / 60_000, 0) / responded.length : null,
    satisfaction: rated.length ? rated.reduce((s, t) => s + t.rating!, 0) / rated.length : null,
    ratings: rated.length,
    byRole,
    byCategory: [...cats.entries()].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count),
    trend,
  };
}

const sortRows = (rows: SupportTicketRow[]) =>
  rows.sort((a, b) => Number(isOpen(b.status)) - Number(isOpen(a.status)) || Number(b.overdue) - Number(a.overdue) || PRIORITY[a.priority].rank - PRIORITY[b.priority].rank || b.updatedAt.localeCompare(a.updatedAt));

/* ── Who is acting ────────────────────────────────────────────────────── */

function me(): SupportPerson {
  const subject = currentSubject();
  const user = accessDb().users.find((u) => u.id === subject.id);
  if (user) return personOf(user);
  const roleIds = subject.roles.map((r) => r.roleId);
  const role: SupportRole = roleIds.includes("student") ? "student" : roleIds.includes("parent") ? "parent" : roleIds.some((r) => r === "teacher" || r === "class-teacher") ? "teacher" : roleIds.includes("staff") ? "staff" : "admin";
  return { id: subject.id, name: subject.name, role };
}

function platformActor() {
  const session = getMockSession();
  const user = platformUserOf(session?.identityId);
  const identity = identityById(session?.identityId);
  if (!user || !identity) throw new ServiceError("Only platform staff can do that.");
  return { id: identity.id, name: identity.name };
}

/** The signed-in person's own requests; a few earlier ones are added the first time so the page isn't empty. */
function ensureMine(state: SupportState, person: SupportPerson) {
  if (state.seeded.has(person.id) || state.tickets.some((t) => t.requester.id === person.id)) return;
  state.seeded.add(person.id);
  const role = person.role === "staff" ? "teacher" : person.role;
  if (role === "admin" || role === "visitor") return;
  const rand = rngFor(`support-mine-${person.id}`);
  const scripts = SCRIPTS[role];
  const user = accessDb().users.find((u) => u.id === person.id);
  const picks = [scripts[0], scripts[2], scripts[5] ?? scripts[1]];
  const ages = [9.2, 2.4, 0.3];
  picks.forEach((script, i) => add(state, fromScript(state, rand, script, person, ages[i], { about: role === "parent" && user ? childLabel(user) : null, agents: deskAgents() })));
}

function find(state: SupportState, id: string) {
  const t = state.tickets.find((x) => x.id === id);
  if (!t) throw new ServiceError("That request no longer exists.");
  return t;
}

function audit(t: SupportTicket, action: string, item: string) {
  auditService.record({ module: "communication", area: "help-desk", action, item: `${t.number} · ${item}`, record: { module: "communication", type: "help-request", id: t.id, label: `${t.number} ${t.subject}`, route: `/help/tickets/${t.id}` } });
}

function post(t: SupportTicket, message: Omit<SupportMessage, "id" | "at">, state: SupportState) {
  const at = new Date().toISOString();
  t.messages.push({ ...message, id: `m${++state.seq}`, at });
  t.updatedAt = at;
  return at;
}

/* ── School desk & requesters ─────────────────────────────────────────── */

const write = <T,>(fn: (state: SupportState) => T) => mockRequest(() => fn(store.get()), null as unknown as T);

export const supportService = {
  /** The school's help desk: every request to or from this school. */
  list: () => mockRequest(() => sortRows(store.get().tickets.map((t) => rowOf(t))), [] as SupportTicketRow[]),
  stats: () => mockRequest(() => statsOf(store.get().tickets), null as SupportStats | null),
  get: (id: string) => mockRequest(() => structuredClone(find(store.get(), id)), null as SupportTicket | null),
  agents: () => mockRequest(deskAgents, [] as SupportAgent[]),
  me: () => mockRequest(me, null as SupportPerson | null),
  /** A parent's children, for "Which child is it about?". */
  myChildren: () =>
    mockRequest(() => {
      const user = accessDb().users.find((u) => u.id === currentSubject().id);
      const ids = user?.childIds.length ? user.childIds : (currentSubject().links.childIds ?? []);
      return ids.map((id) => studentRecord(id)).filter(Boolean).map((s) => `${s!.name} · ${s!.label}`);
    }, [] as string[]),

  /** The signed-in person's own requests (internal notes left out). */
  mine: () =>
    mockRequest(() => {
      const state = store.get();
      const person = me();
      ensureMine(state, person);
      return sortRows(state.tickets.filter((t) => t.requester.id === person.id).map((t) => rowOf(t, true)));
    }, [] as SupportTicketRow[]),
  getMine: (id: string) =>
    mockRequest(() => {
      const t = find(store.get(), id);
      if (t.requester.id !== me().id) throw new ServiceError("You can only open your own requests.");
      return { ...structuredClone(t), messages: t.messages.filter((m) => !m.internal) };
    }, null as SupportTicket | null),

  /** A request from the signed-in person, or one the office logs for a caller or visitor. */
  create: (input: NewTicketInput) =>
    write((state) => {
      const subject = input.subject.trim();
      const body = input.body.trim();
      if (subject.length < 4) throw new ServiceError("Add a short title (at least 4 characters).");
      if (body.length < 10) throw new ServiceError("Describe the problem in a sentence or two.");
      const requester = input.requester ?? me();
      if (requester.role === "visitor" && !requester.name.trim()) throw new ServiceError("Add the visitor's name.");
      if (requester.role === "visitor" && !requester.phone?.trim() && !requester.email?.trim()) throw new ServiceError("Add a phone number or email so the school can reply.");
      const now = new Date().toISOString();
      const priority = input.priority ?? (input.category === "complaint" ? "high" : "normal");
      const t: SupportTicket = {
        id: `hd-${++state.seq}-${hashOf(subject + now)}`,
        number: "",
        schoolId: currentSchoolId(),
        subject,
        category: input.category,
        priority,
        status: "open",
        desk: "school",
        escalated: false,
        requester: { ...requester, id: requester.id || `visitor-${state.seq}` },
        channel: input.channel ?? "portal",
        about: input.about ?? null,
        assignee: null,
        createdAt: now,
        updatedAt: now,
        firstResponseAt: null,
        resolvedAt: null,
        dueAt: dueFrom(now, priority),
        rating: null,
        messages: [{ id: `m${++state.seq}`, at: now, author: { id: requester.id, name: requester.name, side: "requester" }, body, attachments: input.attachments }],
      };
      add(state, t);
      audit(t, "created", `${CATEGORY[t.category].label} request from ${t.requester.name}`);
      return rowOf(t);
    }),

  /** A school admin asks platform support (software, plan, billing). */
  askPlatform: (input: NewTicketInput) =>
    write((state) => {
      if (input.subject.trim().length < 4 || input.body.trim().length < 10) throw new ServiceError("Add a title and a sentence or two about the problem.");
      const person = { ...me(), role: "admin" as const, detail: schoolName(currentSchoolId()) };
      const now = new Date().toISOString();
      const priority = input.priority ?? "normal";
      const t: SupportTicket = {
        id: `ps-${++state.seq}-${hashOf(input.subject + now)}`,
        number: "",
        schoolId: currentSchoolId(),
        subject: input.subject.trim(),
        category: input.category,
        priority,
        status: "open",
        desk: "platform",
        escalated: false,
        requester: person,
        channel: "portal",
        assignee: null,
        createdAt: now,
        updatedAt: now,
        firstResponseAt: null,
        resolvedAt: null,
        dueAt: dueFrom(now, priority),
        rating: null,
        messages: [{ id: `m${++state.seq}`, at: now, author: { id: person.id, name: person.name, side: "requester" }, body: input.body.trim(), attachments: input.attachments }],
      };
      add(state, t);
      audit(t, "created", "Request sent to platform support");
      return rowOf(t);
    }),

  /** The help desk answers (or adds a staff-only note). */
  reply: (id: string, body: string, internal = false) =>
    write((state) => {
      const t = find(state, id);
      if (!body.trim()) throw new ServiceError("Write a reply first.");
      const person = me();
      const side: SupportAuthor["side"] = t.requester.id === person.id ? "requester" : "school";
      post(t, { author: { id: person.id, name: person.name, side }, body: body.trim(), internal: side === "school" && internal }, state);
      if (side === "school" && !internal) {
        t.firstResponseAt ??= t.updatedAt;
        if (t.status === "open" || t.status === "resolved" || t.status === "closed") t.status = "in-progress";
        t.resolvedAt = null;
        t.assignee ??= { id: person.id, name: person.name };
      }
      if (side === "requester" && (t.status === "waiting" || t.status === "resolved")) t.status = t.status === "resolved" ? "open" : "in-progress";
      if (side === "school") audit(t, internal ? "noted" : "replied", internal ? "Staff note added" : "Replied");
      return rowOf(t);
    }),

  setStatus: (id: string, status: SupportStatus, resolution?: string) =>
    write((state) => {
      const t = find(state, id);
      const person = me();
      const before = t.status;
      t.status = status;
      if (status === "resolved" || status === "closed") {
        t.resolvedAt ??= new Date().toISOString();
        if (resolution?.trim()) t.resolution = resolution.trim();
        post(t, { author: { id: person.id, name: person.name, side: "school" }, body: `Marked as ${status}${t.resolution ? `: ${t.resolution}` : "."}`, system: true }, state);
      } else {
        if (before === "resolved" || before === "closed") t.resolvedAt = null;
        post(t, { author: { id: person.id, name: person.name, side: "school" }, body: status === "waiting" ? "Waiting for a reply from the requester." : `Status changed to ${status.replace("-", " ")}.`, system: true }, state);
      }
      audit(t, "status", `${before} → ${status}`);
      return rowOf(t);
    }),

  assign: (id: string, agentId: string | null) =>
    write((state) => {
      const t = find(state, id);
      const agent = deskAgents().find((a) => a.id === agentId) ?? null;
      t.assignee = agent ? { id: agent.id, name: agent.name } : null;
      t.updatedAt = new Date().toISOString();
      audit(t, "assigned", agent ? `Assigned to ${agent.name}` : "Unassigned");
      return rowOf(t);
    }),

  setPriority: (id: string, priority: SupportPriority) =>
    write((state) => {
      const t = find(state, id);
      t.priority = priority;
      t.dueAt = dueFrom(t.createdAt, priority);
      t.updatedAt = new Date().toISOString();
      audit(t, "priority", `Priority set to ${PRIORITY[priority].label}`);
      return rowOf(t);
    }),

  /** Hands a request the school can't fix to platform support. */
  escalate: (id: string, note: string) =>
    write((state) => {
      const t = find(state, id);
      if (t.desk === "platform") throw new ServiceError("Platform support already has this request.");
      if (note.trim().length < 6) throw new ServiceError("Tell platform support what you've tried.");
      const person = me();
      escalateInPlace(state, t, person, note.trim(), new Date(Date.now() - 3 * 3_600_000).toISOString());
      audit(t, "escalated", "Sent to platform support");
      return rowOf(t);
    }),

  /** The requester rates a resolved request. */
  rate: (id: string, rating: number, feedback?: string) =>
    write((state) => {
      const t = find(state, id);
      if (t.requester.id !== me().id) throw new ServiceError("Only the person who asked can rate this.");
      t.rating = Math.max(1, Math.min(5, Math.round(rating)));
      t.feedback = feedback?.trim() || null;
      if (t.status === "resolved") t.status = "closed";
      t.updatedAt = new Date().toISOString();
      return rowOf(t, true);
    }),

  /** The requester says it isn't fixed after all. */
  reopen: (id: string, reason: string) =>
    write((state) => {
      const t = find(state, id);
      const person = me();
      if (t.requester.id !== person.id) throw new ServiceError("Only the person who asked can reopen this.");
      t.status = "open";
      t.resolvedAt = null;
      t.rating = null;
      post(t, { author: { id: person.id, name: person.name, side: "requester" }, body: reason.trim() || "This still isn't fixed." }, state);
      return rowOf(t, true);
    }),
};

/* ── Platform support (every school) ──────────────────────────────────── */

function everySchool<T>(fn: (state: SupportState, schoolId: string) => T[]): T[] {
  return schools()
    .filter((s) => s.status !== "archived")
    .flatMap((s) => withTenant(s.id, () => fn(store.get(), s.id)));
}

function inSchoolOf<T>(schoolId: string, fn: (state: SupportState) => T): T {
  if (!findSchool(schoolId)) throw new ServiceError("That school no longer exists.");
  return withTenant(schoolId, () => fn(store.get()));
}

function platformPost(t: SupportTicket, state: SupportState, body: string, opts: { internal?: boolean; system?: boolean } = {}) {
  const actor = platformActor();
  post(t, { author: { id: actor.id, name: actor.name, side: "platform" }, body, ...opts }, state);
  return actor;
}

function platformLog(t: SupportTicket, action: string, item: string) {
  const actor = platformActor();
  platformAudit.record({ actor: { id: actor.id, name: actor.name, role: "platform-support" }, action, item: `${t.number} ${item} · ${schoolName(t.schoolId)}`, targets: [t.schoolId, t.id] });
  auditService.record({ module: "communication", area: "help-desk", action, item: `${t.number} · ${item}`, actor: { id: `support-${actor.id}`, name: `Support: ${actor.name}`, role: "school-admin" }, record: { module: "communication", type: "help-request", id: t.id, label: `${t.number} ${t.subject}`, route: `/help/tickets/${t.id}` } });
}

export const platformSupportService = {
  /** Every school's requests; platform ones first. */
  list: () => platformRequest(() => (platformActor(), sortRows(everySchool((state) => state.tickets.map((t) => rowOf(t))))), [] as SupportTicketRow[]),
  stats: () => platformRequest(() => statsOf(everySchool((state) => state.tickets.filter((t) => t.desk === "platform"))), null as SupportStats | null),
  schoolStats: () =>
    platformRequest(
      () =>
        schools()
          .filter((s) => s.status !== "archived")
          .map((s) => {
            const tickets = withTenant(s.id, () => store.get().tickets);
            const open = tickets.filter((t) => isOpen(t.status));
            return { schoolId: s.id, name: s.name, open: open.length, platform: open.filter((t) => t.desk === "platform").length, overdue: open.filter((t) => isOverdue(t)).length };
          })
          .sort((a, b) => b.platform - a.platform || b.open - a.open),
      [] as { schoolId: string; name: string; open: number; platform: number; overdue: number }[],
    ),
  get: (schoolId: string, id: string) => platformRequest(() => inSchoolOf(schoolId, (state) => structuredClone(find(state, id))), null as SupportTicket | null),
  agents: () => platformRequest(platformAgents, [] as SupportAgent[]),

  reply: (schoolId: string, id: string, body: string, internal = false) =>
    platformRequest(
      () =>
        inSchoolOf(schoolId, (state) => {
          const t = find(state, id);
          if (!body.trim()) throw new ServiceError("Write a reply first.");
          const actor = platformPost(t, state, body.trim(), { internal });
          if (!internal) {
            t.firstResponseAt ??= t.updatedAt;
            if (t.status === "open") t.status = "in-progress";
            if (t.desk === "platform") t.assignee ??= { id: actor.id, name: actor.name };
          }
          platformLog(t, internal ? "noted" : "replied", internal ? "Support note" : "Platform support replied");
          return rowOf(t);
        }),
      null as unknown as SupportTicketRow,
    ),

  setStatus: (schoolId: string, id: string, status: SupportStatus, resolution?: string) =>
    platformRequest(
      () =>
        inSchoolOf(schoolId, (state) => {
          const t = find(state, id);
          t.status = status;
          if (status === "resolved" || status === "closed") {
            t.resolvedAt ??= new Date().toISOString();
            if (resolution?.trim()) t.resolution = resolution.trim();
          } else t.resolvedAt = null;
          platformPost(t, state, status === "resolved" || status === "closed" ? `Marked as ${status} by platform support${t.resolution ? `: ${t.resolution}` : "."}` : `Status changed to ${status.replace("-", " ")}.`, { system: true });
          platformLog(t, "status", `Status: ${status}`);
          return rowOf(t);
        }),
      null as unknown as SupportTicketRow,
    ),

  assign: (schoolId: string, id: string, agentId: string | null) =>
    platformRequest(
      () =>
        inSchoolOf(schoolId, (state) => {
          const t = find(state, id);
          const agent = platformAgents().find((a) => a.id === agentId) ?? null;
          t.assignee = agent ? { id: agent.id, name: agent.name } : null;
          t.updatedAt = new Date().toISOString();
          platformLog(t, "assigned", agent ? `Assigned to ${agent.name}` : "Unassigned");
          return rowOf(t);
        }),
      null as unknown as SupportTicketRow,
    ),

  setPriority: (schoolId: string, id: string, priority: SupportPriority) =>
    platformRequest(
      () =>
        inSchoolOf(schoolId, (state) => {
          const t = find(state, id);
          t.priority = priority;
          t.dueAt = dueFrom(t.createdAt, priority);
          t.updatedAt = new Date().toISOString();
          platformLog(t, "priority", `Priority: ${PRIORITY[priority].label}`);
          return rowOf(t);
        }),
      null as unknown as SupportTicketRow,
    ),

  /** Platform support takes over a school's request. */
  takeOver: (schoolId: string, id: string) =>
    platformRequest(
      () =>
        inSchoolOf(schoolId, (state) => {
          const t = find(state, id);
          if (t.desk === "platform") return rowOf(t);
          const actor = platformActor();
          t.desk = "platform";
          t.escalated = true;
          t.assignee = { id: actor.id, name: actor.name };
          platformPost(t, state, "Platform support took this over from the school's help desk.", { system: true });
          platformLog(t, "took-over", "Taken over by platform support");
          return rowOf(t);
        }),
      null as unknown as SupportTicketRow,
    ),

  /** Hands a request back to the school's own desk. */
  returnToSchool: (schoolId: string, id: string, note: string) =>
    platformRequest(
      () =>
        inSchoolOf(schoolId, (state) => {
          const t = find(state, id);
          if (!t.escalated) throw new ServiceError("Only requests the school sent can be handed back.");
          t.desk = "school";
          t.escalated = false;
          t.assignee = null;
          platformPost(t, state, `Handed back to the school${note.trim() ? `: ${note.trim()}` : "."}`, { system: true });
          platformLog(t, "returned", "Handed back to the school");
          return rowOf(t);
        }),
      null as unknown as SupportTicketRow,
    ),
};

/** Tests: start again from the seed. */
export const resetSupportStore = () => store.resetAll();
