/** Notices: the notice board, its read status and reminders. Reads the one communication store. */
import { scopedService } from "@/services/tenantClient";
import { pct } from "@/lib/communication/delivery";
import { audienceOf, commNow, createMessage, db, liveRecipients, nextId, peopleCounts, releaseDue, send, touch } from "@/services/commStore";
import { mockRequest, QUICK_DELAY, ServiceError } from "@/services/source";
import { studentsReached } from "@/services/student/audience";
import { emitNotification } from "@/services/notify";
import type { AudienceRole, AudienceRule, Notice, NoticeCategory, NoticeStatus } from "@/types/communication";
import { schoolName } from "@/services/branding";

const req = <T,>(build: () => T, empty: T) => mockRequest(build, empty, QUICK_DELAY);

export interface NoticeView extends Notice {
  readPct: number;
  /** People who opened it but haven't read it (for "Send SMS reminder"). */
  notRead: number;
}

/** Published notices past their expiry become expired. */
function expire() {
  releaseDue();
  const now = commNow();
  let changed = false;
  for (const n of db().notices) {
    if (n.status === "published" && n.expiresAt && n.expiresAt < now) {
      n.status = "expired";
      n.pinned = false;
      changed = true;
    }
  }
  if (changed) touch();
}

function view(n: Notice): NoticeView {
  const s = db();
  const m = n.messageId ? s.messages.find((x) => x.id === n.messageId) : null;
  if (!m || n.status === "draft" || n.status === "scheduled") {
    return { ...n, recipientCount: m?.recipientCount ?? n.recipientCount, readCount: 0, ackCount: 0, rsvpCount: 0, readPct: 0, notRead: 0 };
  }
  const p = peopleCounts(m);
  return { ...n, recipientCount: p.recipients, readCount: p.read, ackCount: p.acted, rsvpCount: n.rsvp ? p.acted : 0, readPct: pct(p.read, p.recipients), notRead: Math.max(0, p.recipients - p.read) };
}

export interface NoticeQuery {
  tab?: NoticeStatus;
  category?: NoticeCategory | "all";
  audience?: AudienceRole | "all";
  search?: string;
  from?: string;
  to?: string;
}

function matchesAudience(n: Notice, role: AudienceRole) {
  return n.audience.rules.some((r) => ("role" in r ? r.role === role : role === "parents"));
}

function list(q: NoticeQuery): NoticeView[] {
  expire();
  const term = q.search?.trim().toLowerCase();
  return db()
    .notices.filter((n) => (q.tab ? n.status === q.tab : true))
    .filter((n) => !q.category || q.category === "all" || n.category === q.category || (q.category === "urgent" && n.category === "emergency"))
    .filter((n) => !q.audience || q.audience === "all" || matchesAudience(n, q.audience))
    .filter((n) => (!q.from || n.publishAt.slice(0, 10) >= q.from) && (!q.to || n.publishAt.slice(0, 10) <= q.to))
    .filter((n) => !term || n.title.toLowerCase().includes(term) || n.body.toLowerCase().includes(term))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || (q.tab === "scheduled" ? a.publishAt.localeCompare(b.publishAt) : b.publishAt.localeCompare(a.publishAt)))
    .map(view);
}

function counts(): Record<NoticeStatus, number> {
  expire();
  const out: Record<NoticeStatus, number> = { published: 0, scheduled: 0, draft: 0, expired: 0, archived: 0 };
  for (const n of db().notices) out[n.status]++;
  return out;
}

function require(id: string): Notice {
  const n = db().notices.find((x) => x.id === id);
  if (!n) throw new ServiceError("That notice no longer exists.");
  return n;
}

/** Sends an SMS (or app reminder) to everyone who hasn't read the notice. */
function remindNonReaders(id: string, channel: "sms" | "app" = "sms") {
  const n = require(id);
  const m = n.messageId ? db().messages.find((x) => x.id === n.messageId) : null;
  if (!m) throw new ServiceError("This notice hasn't been sent yet.");
  const read = new Set(liveRecipients(m).filter((r) => r.state === "read" || r.state === "acted").map((r) => r.contactId));
  const all = new Set(liveRecipients(m).map((r) => r.contactId));
  const ids = [...all].filter((x) => !read.has(x));
  if (!ids.length) throw new ServiceError("Everyone has read this notice.");
  const r = send({ kind: "reminder", source: "communication", trigger: "Notice reminder", audience: audienceOf([{ kind: "people", ids }], `${ids.length} who haven't read it`, "static"), channels: [channel], content: { title: `Reminder: ${n.title}`, body: `Reminder: please read "${n.title}" in the ${schoolName()} app.` } });
  return { recipients: r.recipientCount, messageId: r.id };
}

/** Publishes a draft, or sends a scheduled notice now (its queued message is cancelled). */
function publish(id: string) {
  const n = require(id);
  if (n.status !== "draft" && n.status !== "scheduled") throw new ServiceError("This notice has already gone out.");
  const queued = n.messageId ? db().messages.find((x) => x.id === n.messageId) : null;
  if (queued && queued.status === "scheduled") queued.status = "cancelled";
  const m = createMessage({ kind: "notice", source: "communication", trigger: "Notice", audience: n.audience, channels: n.channels, content: { title: n.title, body: n.body, bodyNe: n.bodyNe }, attachments: n.attachments, noticeId: n.id, live: true });
  n.messageId = m.id;
  n.status = "published";
  n.publishAt = commNow();
  touch();
  // Students it reaches see it in their app's bell.
  const students = studentsReached(n.audience.rules);
  if (students.length) emitNotification("student-notice", { id: n.id, to: { studentIds: students }, data: { title: n.title, from: n.author } });
}

function duplicate(id: string): string {
  const n = require(id);
  const copy: Notice = { ...n, id: nextId("nt"), title: `${n.title} (copy)`, status: "draft", pinned: false, messageId: null, publishAt: commNow(), rsvpCount: 0, readCount: 0, ackCount: 0 };
  db().notices.unshift(copy);
  touch();
  return copy.id;
}

function setStatus(id: string, status: NoticeStatus) {
  const n = require(id);
  n.status = status;
  if (status !== "published") n.pinned = false;
  touch();
}

export interface NoticeEdit {
  title: string;
  body: string;
  category: NoticeCategory;
  expiresAt: string | null;
}

/** A notice another module sends (an optional subject window opening). Goes out at once, in the app. */
export function postNotice(input: { title: string; body: string; category: NoticeCategory; rules: AudienceRule[]; author: string }): string {
  const id = nextId("nt");
  const audience = audienceOf(input.rules);
  db().notices.unshift({
    id, title: input.title, body: input.body, category: input.category, audience, channels: ["app"], status: "draft", pinned: false,
    publishAt: commNow(), expiresAt: null, author: input.author, attachments: [], requireAck: false, rsvp: false,
    rsvpCount: 0, recipientCount: 0, readCount: 0, ackCount: 0, messageId: null, eventId: null,
  });
  publish(id);
  return id;
}

/** Corrections to a notice: the app shows the new text; SMS already sent can't change. */
function update(id: string, e: NoticeEdit) {
  const n = require(id);
  if (!e.title.trim() || !e.body.trim()) throw new ServiceError("A notice needs a title and text.");
  n.title = e.title.trim();
  n.body = e.body.trim();
  n.category = e.category;
  n.expiresAt = e.expiresAt;
  const m = n.messageId ? db().messages.find((x) => x.id === n.messageId) : null;
  if (m) m.content = { ...m.content, title: n.title, body: n.body };
  touch();
}

export const noticeService = scopedService({
  update: (id: string, e: NoticeEdit) => req(() => update(id, e), undefined),
  list: (q: NoticeQuery = {}) => req(() => list(q), []),
  counts: () => req(counts, null),
  get: (id: string) => req(() => view(require(id)), null),
  /** Newest published notices (hub, dashboard). */
  recent: (n = 3) => req(() => list({ tab: "published" }).sort((a, b) => b.publishAt.localeCompare(a.publishAt)).slice(0, n), []),
  /** What the school TV rotates through: pinned first. */
  display: () => req(() => list({ tab: "published" }), []),
  pin: (id: string, pinned: boolean) =>
    req(() => {
      const n = require(id);
      if (n.status !== "published") throw new ServiceError("Only published notices can be pinned.");
      n.pinned = pinned;
      touch();
    }, undefined),
  archive: (id: string) => req(() => setStatus(id, "archived"), undefined),
  restore: (id: string) => req(() => setStatus(id, "published"), undefined),
  remove: (id: string) =>
    req(() => {
      const n = require(id);
      if (n.status !== "draft") throw new ServiceError("Only drafts can be deleted; archive a sent notice instead.");
      db().notices = db().notices.filter((x) => x.id !== id);
      touch();
    }, undefined),
  duplicate: (id: string) => req(() => duplicate(id), ""),
  publish: (id: string) => req(() => publish(id), undefined),
  remindNonReaders: (id: string, channel?: "sms" | "app") => req(() => remindNonReaders(id, channel), { recipients: 0, messageId: "" }),
});

/** Sync read for other modules (Dashboard notice widget mapping). */
export function publishedNotices(): NoticeView[] {
  return list({ tab: "published" });
}
