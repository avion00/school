/** Two-way conversations with parents (Inbox). */
import { scopedService } from "@/services/tenantClient";
import { addMinutes } from "@/lib/communication/time";
import { CANNED_PARENT_REPLIES, PRINCIPAL } from "@/mocks/communication";
import { commNow, db, dir, nextId, touch } from "@/services/commStore";
import { getRosterFacts } from "@/services/attendanceService";
import { getFinanceFacts } from "@/services/financeStore";
import { getStaffFacts } from "@/services/teacherService";
import { mockRequest, QUICK_DELAY, ServiceError } from "@/services/source";
import type { Channel, Conversation, ConversationMessage, ConversationTag } from "@/types/communication";
import { emitNotification } from "@/services/notify";
import { currentSubject } from "@/services/accessSession";

const req = <T,>(build: () => T, empty: T) => mockRequest(build, empty, QUICK_DELAY);

export type InboxTab = "all" | "unread" | "urgent" | "assigned";

/** "Assigned to me": conversations the signed-in principal has taken. */
const ME = PRINCIPAL.id;

function require(id: string): Conversation {
  const c = db().conversations.find((x) => x.id === id);
  if (!c) throw new ServiceError("That conversation no longer exists.");
  return c;
}

/** One new parent message arrives about once a minute while the inbox is open (scripted demo). */
function tick() {
  const s = db();
  if (!s.arrivals.length || Date.now() - s.lastArrivalAt < 60_000) return;
  const next = s.arrivals.shift()!;
  s.lastArrivalAt = Date.now();
  const c = s.conversations.find((x) => x.id === next.conversationId);
  if (!c) return;
  const at = commNow();
  s.convMessages.push({ id: nextId("cm"), conversationId: c.id, from: "parent", authorName: c.parentName, body: next.text, at, read: false, channel: "app" });
  c.unread++;
  c.status = "open";
  c.lastMessage = next.text;
  c.lastMessageAt = at;
  c.slaDueAt = c.slaDueAt ?? addMinutes(at, 240);
  touch();
  emitNotification(c.urgent ? "message-urgent" : "message-received", { id: c.id, member: `${c.id}:${at}`, actor: null, to: { userIds: [currentSubject().id], contactIds: c.assigneeId ? [c.assigneeId] : [] }, data: { person: `${c.parentName} (parent)`, preview: next.text } });
}

function list(tab: InboxTab, search?: string): Conversation[] {
  tick();
  const term = search?.trim().toLowerCase();
  return db()
    .conversations.filter((c) => {
      if (tab === "unread" && !c.unread) return false;
      if (tab === "urgent" && (!c.urgent || c.status === "resolved")) return false;
      if (tab === "assigned" && c.assigneeId !== ME) return false;
      return !term || `${c.parentName} ${c.studentName} ${c.classLabel} ${c.lastMessage}`.toLowerCase().includes(term);
    })
    .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))
    .map((c) => ({ ...c, tags: [...c.tags] }));
}

/** Conversations with unread messages (the sidebar badge). Sync. */
export function unreadConversations(): number {
  tick();
  return db().conversations.filter((c) => c.unread > 0).length;
}

function counts() {
  const cs = db().conversations;
  return { all: cs.length, unread: cs.filter((c) => c.unread).length, urgent: cs.filter((c) => c.urgent && c.status !== "resolved").length, assigned: cs.filter((c) => c.assigneeId === ME).length };
}

function thread(id: string): ConversationMessage[] {
  require(id);
  return db().convMessages.filter((m) => m.conversationId === id).sort((a, b) => a.at.localeCompare(b.at));
}

function markRead(id: string) {
  const c = require(id);
  for (const m of db().convMessages) if (m.conversationId === id) m.read = true;
  c.unread = 0;
  touch();
}

function reply(id: string, body: string, channel: Channel) {
  const c = require(id);
  if (!body.trim()) throw new ServiceError("Write a reply first.");
  const at = commNow();
  const m: ConversationMessage = { id: nextId("cm"), conversationId: id, from: "staff", authorName: PRINCIPAL.name, body: body.trim(), at, read: true, channel };
  db().convMessages.push(m);
  for (const x of db().convMessages) if (x.conversationId === id) x.read = true;
  c.unread = 0;
  c.lastMessage = m.body;
  c.lastMessageAt = at;
  c.slaDueAt = null;
  // A short thank-you from some parents later in the demo.
  if (Math.random() < 0.5) db().arrivals.push({ conversationId: id, text: CANNED_PARENT_REPLIES[Math.floor(Math.random() * CANNED_PARENT_REPLIES.length)] });
  touch();
  return m;
}

/** Student mini profile for the context panel (from the attendance, finance and teacher stores). */
function context(id: string) {
  const c = require(id);
  const roster = getRosterFacts();
  const st = roster.student(c.studentId);
  const finance = getFinanceFacts();
  const fin = finance.knows(c.studentId) ? finance.student(c.studentId) : null;
  // Last GPA: a stable figure from the student's attendance pattern until results are wired per student.
  const pct = roster.attendancePct(c.studentId);
  const gpa = Math.round(Math.min(4, Math.max(1.6, 1.2 + (pct / 100) * 2.6 + ((c.studentId.charCodeAt(c.studentId.length - 1) % 5) - 2) * 0.1)) * 10) / 10;
  return {
    studentId: c.studentId,
    name: c.studentName,
    classLabel: c.classLabel,
    roll: st?.roll ?? null,
    photoUrl: st?.photoUrl ?? null,
    hasProfile: st?.hasProfile ?? false,
    attendancePct: pct,
    feesDue: fin ? fin.due : 0,
    gpa,
    parentPhone: dir().byId.get(c.contactId)?.phone ?? null,
    sectionId: st?.sectionId ?? null,
  };
}

function teachers() {
  const staff = getStaffFacts();
  return staff.timetableInput().teachers.filter((t) => t.active).map((t) => ({ id: t.id, name: t.name, photoUrl: t.photoUrl, classTeacherOf: t.classTeacherOf, department: t.department }));
}

function create(input: { studentId: string; text: string; tags: ConversationTag[] }) {
  const d = dir();
  const parentId = d.parentOf.get(input.studentId);
  const parent = parentId ? d.byId.get(parentId) : null;
  if (!parent) throw new ServiceError("That student has no parent contact.");
  if (!input.text.trim()) throw new ServiceError("Write the first message.");
  const existing = db().conversations.find((c) => c.contactId === parent.id && c.studentId === input.studentId);
  if (existing) {
    reply(existing.id, input.text, "app");
    return existing.id;
  }
  const id = nextId("cv");
  const at = commNow();
  db().conversations.unshift({
    id, contactId: parent.id, parentName: parent.name, studentId: input.studentId, studentName: d.studentName.get(input.studentId) ?? "",
    classLabel: (d.sectionLabel.get(d.sectionOf.get(input.studentId) ?? "") ?? "").replace(/^Class /, ""), tags: input.tags, assigneeId: null, assigneeName: null,
    urgent: false, toneFlag: null, unread: 0, status: "open", lastMessageAt: at, lastMessage: input.text.trim(), slaDueAt: null, channel: "app",
  });
  db().convMessages.push({ id: nextId("cm"), conversationId: id, from: "staff", authorName: PRINCIPAL.name, body: input.text.trim(), at, read: true, channel: "app" });
  touch();
  return id;
}

/** Students for "New conversation" (name or class). */
function searchStudents(q: string) {
  const d = dir();
  const term = q.trim().toLowerCase();
  if (term.length < 2) return [];
  return [...d.studentName.entries()]
    .map(([id, name]) => ({ id, name, classLabel: (d.sectionLabel.get(d.sectionOf.get(id) ?? "") ?? "").replace(/^Class /, ""), parent: d.byId.get(d.parentOf.get(id) ?? "")?.name ?? "" }))
    .filter((x) => `${x.name} ${x.classLabel} ${x.parent}`.toLowerCase().includes(term))
    .slice(0, 12);
}

export const inboxService = scopedService({
  searchStudents: (q: string) => req(() => searchStudents(q), []),
  list: (tab: InboxTab = "all", search?: string) => req(() => list(tab, search), []),
  counts: () => req(counts, { all: 0, unread: 0, urgent: 0, assigned: 0 }),
  get: (id: string) => req(() => ({ ...require(id) }), null),
  thread: (id: string) => req(() => thread(id), []),
  markRead: (id: string) => req(() => markRead(id), undefined),
  reply: (id: string, body: string, channel: Channel = "app") => req(() => reply(id, body, channel), null),
  assign: (id: string, teacherId: string | null) =>
    req(() => {
      const c = require(id);
      const t = teacherId === ME ? { id: ME, name: PRINCIPAL.name } : teachers().find((x) => x.id === teacherId);
      c.assigneeId = t?.id ?? null;
      c.assigneeName = t?.name ?? null;
      touch();
    }, undefined),
  resolve: (id: string, resolved = true) =>
    req(() => {
      const c = require(id);
      c.status = resolved ? "resolved" : "open";
      if (resolved) {
        c.urgent = false;
        c.slaDueAt = null;
      }
      touch();
    }, undefined),
  setTags: (id: string, tags: ConversationTag[]) =>
    req(() => {
      require(id).tags = tags;
      touch();
    }, undefined),
  setUrgent: (id: string, urgent: boolean) =>
    req(() => {
      require(id).urgent = urgent;
      touch();
    }, undefined),
  context: (id: string) => req(() => context(id), null),
  teachers: () => req(teachers, []),
  create: (input: { studentId: string; text: string; tags: ConversationTag[] }) => req(() => create(input), ""),
  me: ME,
});
