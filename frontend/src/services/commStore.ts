/**
 * The ONE communication store: outbox (every outgoing message from any
 * module), recipients and their delivery, notices, conversations, templates,
 * automations, calendar events, holidays, closures and surveys.
 *
 * People come from the existing stores (attendance roster, teachers, finance
 * dues). Delivery is simulated (lib/communication/delivery) with a full
 * lifecycle per recipient; "current" states are read at the communication
 * clock, which starts at 26 Nov 2025, 10:30 AM and runs in real time, so sends,
 * reads and fallbacks progress while the app is open.
 */
import { currentSchoolId } from "@/lib/tenancy/context";
import { idTag } from "@/lib/tenancy/ids";
import { tenantState } from "@/lib/tenancy/tenantStore";
import { audienceLabel, resolveAudience, type Directory, type DirectoryStudent } from "@/lib/communication/audience";
import { academicData, academicsVersion } from "@/services/academicsStore";
import { houseData, optionalSubjectsOf } from "@/services/academicsFacts";
import { bsRangeLabel } from "@/lib/communication/bs";
import { needsFallback, planChannels, releaseAt, fallbackDueAt } from "@/lib/communication/channels";
import { funnelOf, simulateDelivery } from "@/lib/communication/delivery";
import { countSms } from "@/lib/communication/sms";
import { addDays, addMinutes, eachDay, stampAt, weekdayOf } from "@/lib/communication/time";
import { workingDays } from "@/lib/communication/holidays";
import {
  COMM_START_TIME,
  COMM_TODAY,
  PRINCIPAL,
  SEED_AUTOMATIONS,
  SEED_CAMPAIGNS,
  SEED_CONVERSATIONS,
  SEED_EVENTS,
  SEED_HOLIDAYS,
  SEED_NOTICES,
  SEED_SURVEYS,
  SEED_TEMPLATES,
  SMS_CREDITS_START,
  SURVEY_COMMENTS,
  TRANSPORT_ROUTES,
} from "@/mocks/communication";
import { rngFor } from "@/mocks/students";
import { localise, seedProfile, seedSection } from "@/mocks/schools";
import { absentTodayIds, getRosterFacts } from "@/services/attendanceService";
import { getFinanceFacts } from "@/services/financeStore";
import { getStaffFacts } from "@/services/teacherService";
import { displayPhone, familyOfGuardian, fullName, linksOfGuardian, parentsData, primaryContactOf } from "@/services/parentsStore";
import type {
  Audience,
  AudienceRule,
  Automation,
  CalendarEvent,
  Channel,
  Closure,
  Contact,
  Conversation,
  ConversationMessage,
  DeliveryState,
  Holiday,
  Message,
  MessageKind,
  Notice,
  QuietHours,
  Recipient,
  SendInput,
  SourceModule,
  Survey,
  SurveyResponse,
  Template,
} from "@/types/communication";
import { smsSignature, schoolName, emailDomain } from "@/services/branding";
import { eventOf, preferenceFor } from "@/lib/settings/notifications";
import { getSettingsState, schoolSetting } from "@/services/settingsStore";
import { emitNotification } from "@/services/notify";
import { formatNumber } from "@/lib/format";
import { auditService } from "@/services/auditService";
import { assertPlanLimit } from "@/services/platform/plan";
import { platformSetting } from "@/services/platform/enforcedRules";
import { platformFlagAllows } from "@/services/platformFlags";
import { ServiceError } from "@/services/source";
import { parentGroupIds } from "@/services/parentGroups";

/* ── Clock ────────────────────────────────────────────────────────────── */

let startedAt = Date.now();
const START = stampAt(COMM_TODAY, COMM_START_TIME);

/** The communication clock: 26 Nov 2025 from 10:30 AM, running in real time. */
export function commNow() {
  return addMinutes(START, (Date.now() - startedAt) / 60_000);
}
export function commToday() {
  return commNow().slice(0, 10);
}

/* ── Directory (people) ───────────────────────────────────────────────── */

interface DirectoryCache {
  contacts: Contact[];
  byId: Map<string, Contact>;
  /** Student id → parent contact id. */
  parentOf: Map<string, string>;
  studentName: Map<string, string>;
  sectionOf: Map<string, string>;
  gradeOf: Map<string, number>;
  sectionLabel: Map<string, string>;
  routes: Map<string, string | null>;
  departments: Record<string, string>;
  badNumbers: Set<string>;
  teacherIds: string[];
  /** The parents store version the parent contacts were built from. */
  parentsVersion: number;
}

let dirCache: DirectoryCache | null = null;

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function buildDirectory(): DirectoryCache {
  const roster = getRosterFacts();
  const sectionLabel = new Map(roster.sections.map((s) => [s.sectionId, s.label]));
  const gradeOfSection = new Map(roster.sections.map((s) => [s.sectionId, s.grade]));
  const contacts: Contact[] = [];
  const parentOf = new Map<string, string>();
  const studentName = new Map<string, string>();
  const sectionOf = new Map<string, string>();
  const gradeOf = new Map<string, number>();
  const routes = new Map<string, string | null>();
  const badNumbers = new Set<string>();
  // Parents come from the parents store: each family's main contact gets the broadcasts.
  const data = parentsData();
  const familyLabel = (ids: string[]) => ids.map((id) => sectionLabel.get(sectionOf.get(id) ?? getRosterFacts().student(id)?.sectionId ?? "") ?? "").join(", ");

  for (const st of roster.students()) {
    studentName.set(st.id, st.name);
    sectionOf.set(st.id, st.sectionId);
    gradeOf.set(st.id, gradeOfSection.get(st.sectionId) ?? 0);
    const rr = rngFor(`comm-route-${st.id}`);
    routes.set(st.id, rr() < 0.45 ? TRANSPORT_ROUTES[Math.floor(rr() * TRANSPORT_ROUTES.length)] : null);
    const main = primaryContactOf(st.id);
    if (main) parentOf.set(st.id, main.id);

    const grade = gradeOfSection.get(st.sectionId) ?? 0;
    contacts.push({
      id: st.id,
      name: st.name,
      role: "students",
      phone: null,
      email: null,
      hasApp: grade >= 4 && rngFor(`comm-app-${st.id}`)() < 0.9,
      language: "en",
      optedOut: [],
      studentIds: [st.id],
      detail: sectionLabel.get(st.sectionId) ?? "",
    });
  }

  const mainIds = new Set(parentOf.values());
  for (const g of data.guardians.values()) {
    if (g.status === "archived") continue;
    const links = linksOfGuardian(g.id);
    if (!links.some((l) => l.receivesCommunications) && !mainIds.has(g.id)) continue;
    const studentIds = (familyOfGuardian(g.id)?.studentIds ?? links.map((l) => l.studentId)).filter((id) => links.some((l) => l.studentId === id));
    const phone = g.phones.find((p) => p.isPrimary) ?? g.phones[0];
    if (phone && !phone.verified) badNumbers.add(g.id);
    contacts.push({
      id: g.id,
      name: fullName(g),
      role: "parents",
      phone: phone ? displayPhone(phone.number) : null,
      email: g.email ?? null,
      hasApp: g.preferredChannel === "app",
      language: g.preferredLanguage,
      optedOut: phone?.smsOptOut ? ["sms"] : [],
      studentIds,
      detail: familyLabel(studentIds),
      ...(mainIds.has(g.id) ? {} : { secondary: true }),
    });
  }

  const departments: Record<string, string> = {};
  const teacherIds: string[] = [];
  for (const t of getStaffFacts().timetableInput().teachers) {
    if (!t.active) continue;
    const r = rngFor(`comm-teacher-${t.id}`);
    const [first, ...rest] = t.fullName.toLowerCase().split(" ");
    departments[t.id] = cap(t.department);
    teacherIds.push(t.id);
    contacts.push({
      id: t.id,
      name: t.name,
      role: "teachers",
      phone: `98${String(41_000_000 + Math.floor(r() * 8_999_999)).padStart(8, "0")}`,
      email: `${first}.${rest.join("")}@${seedProfile().domain}`,
      hasApp: true,
      language: "en",
      optedOut: [],
      studentIds: [],
      detail: cap(t.department),
    });
  }
  contacts.push({ id: PRINCIPAL.id, name: PRINCIPAL.name, role: "staff", phone: seedProfile().pinned ? "9851000001" : `98510${seedProfile().tag.charCodeAt(0)}001`, email: PRINCIPAL.email, hasApp: true, language: "en", optedOut: [], studentIds: [], detail: "Principal" });

  return { contacts, byId: new Map(contacts.map((c) => [c.id, c])), parentOf, studentName, sectionOf, gradeOf, sectionLabel, routes, departments, badNumbers, teacherIds, parentsVersion: data.version };
}

let dirVersion = -1;

/** Students keep their contacts; their class and section follow Academics. */
function followSections(d: DirectoryCache) {
  const roster = getRosterFacts();
  const grades = new Map(roster.sections.map((s) => [s.sectionId, s.grade]));
  for (const s of roster.sections) d.sectionLabel.set(s.sectionId, s.label);
  for (const st of roster.students()) {
    if (!d.sectionOf.has(st.id)) continue;
    d.sectionOf.set(st.id, st.sectionId);
    d.gradeOf.set(st.id, grades.get(st.sectionId) ?? 0);
  }
}

export function dir(): DirectoryCache {
  // A parent added, edited or relinked: rebuild the people list.
  if (dirCache && dirCache.parentsVersion !== parentsData().version) {
    dirCache = null;
    dirFacts = null;
  }
  if (!dirCache) {
    dirCache = buildDirectory();
    dirVersion = academicsVersion();
  } else if (dirVersion !== academicsVersion()) {
    dirVersion = academicsVersion();
    followSections(dirCache);
    dirFacts = null;
  }
  return dirCache;
}

let dirFacts: { at: number; value: Directory } | null = null;

/** Directory facts for audience resolution (dues and absences are re-read every few seconds). */
export function directory(): Directory {
  if (dirFacts && Date.now() - dirFacts.at < 3_000) return dirFacts.value;
  const d = dir();
  const finance = getFinanceFacts();
  const absent = new Set(absentTodayIds());
  const academics = academicData();
  const sections = new Map(academics.sections.map((s) => [s.id, s]));
  const houses = new Map(houseData().members.map((m) => [m.studentId, m.houseId]));
  const students: DirectoryStudent[] = [...d.sectionOf.entries()].map(([id, sectionId]) => ({
    id,
    sectionId,
    houseId: houses.get(id) ?? null,
    streamId: sections.get(sectionId)?.streamId ?? null,
    optionalSubjectIds: optionalSubjectsOf(id, sections.get(sectionId)?.classId ?? "").map((x) => x.subjectId),
    grade: d.gradeOf.get(id) ?? 0,
    hasDues: finance.knows(id) && finance.hasDues(id),
    absentToday: absent.has(id),
    route: d.routes.get(id) ?? null,
  }));
  dirFacts = { at: Date.now(), value: { contacts: d.contacts, students, departments: d.departments, parentGroups: parentGroupIds } };
  return dirFacts.value;
}

export function sectionLabelOf(id: string) {
  return dir().sectionLabel.get(id) ?? id;
}
export function labelFor(rules: AudienceRule[]) {
  return audienceLabel(rules, sectionLabelOf);
}
export function audienceOf(rules: AudienceRule[], label?: string, type: Audience["type"] = "dynamic"): Audience {
  return { type, rules, label: label ?? labelFor(rules) };
}

/* ── State ────────────────────────────────────────────────────────────── */

export interface CommState {
  seq: number;
  /** Bumped on every write (cheap change detection for derived caches). */
  version: number;
  messages: Message[];
  recipients: Map<string, Recipient[]>;
  notices: Notice[];
  conversations: Conversation[];
  convMessages: ConversationMessage[];
  templates: Template[];
  automations: Automation[];
  events: CalendarEvent[];
  holidays: Holiday[];
  closures: Closure[];
  surveys: Survey[];
  responses: SurveyResponse[];
  /** Credits spent by sends made in this session. */
  creditsSpent: number;
  creditsBought: number;
  /** Consent slips not signed yet, per event (student ids). */
  consentUnsigned: Map<string, string[]>;
  /** Queued live inbox arrivals (one shows up every so often). */
  arrivals: { conversationId: string; text: string }[];
  lastArrivalAt: number;
}

let state: CommState | null = null;
tenantState("communication", {
  init: () => ({ startedAt: Date.now(), dirCache: null as DirectoryCache | null, dirFacts: null as typeof dirFacts, state: null as CommState | null }),
  save: () => ({ startedAt, dirCache, dirFacts, state }),
  load: (s) => ({ startedAt, dirCache, dirFacts, state } = s),
});

export function db(): CommState {
  if (!state) state = seed();
  return state;
}

/** Tests / dev panel: start again from the seed. */
export function resetCommStore() {
  state = null;
  dirCache = null;
  dirFacts = null;
  startedAt = Date.now();
}

export function nextId(prefix: string) {
  return `${prefix}-${idTag(currentSchoolId())}${++db().seq}`;
}
export function touch() {
  db().version++;
}

/* ── Delivery ─────────────────────────────────────────────────────────── */

/** People read more in the evening and less at midday. */
function readBiasAt(stamp: string): number {
  const h = Number(stamp.slice(11, 13));
  if (h >= 18 && h < 20) return 1.09;
  if (h >= 20) return 0.97;
  if (h < 8) return 0.92;
  if (h >= 12 && h < 16) return 0.94;
  return 1;
}

/** Quiet hours from Settings › Messaging (equal times = none). */
export const schoolQuietHours = (): QuietHours =>
  schoolSetting("messaging.quietEnabled") ? { from: schoolSetting("messaging.quietFrom"), to: schoolSetting("messaging.quietTo") } : { from: "00:00", to: "00:00" };

const FAR = "9999-12-31T00:00:00";
const ACTIONABLE: MessageKind[] = ["notice", "reminder"];

/** Every contact a message reaches, with each channel's full simulated lifecycle. */
function materialise(m: Message, spreadSeconds = 0): Recipient[] {
  const d = dir();
  const sentAt = m.sentAt ?? m.scheduledAt ?? m.createdAt;
  const { contacts } = resolveAudience(m.audience, directory(), m.channels);
  const out: Recipient[] = [];
  const smsText = m.content.sms || m.content.body;
  const segments = Math.max(1, countSms(smsText).segments);
  let credits = 0;
  const quietHours = schoolQuietHours();
  const settings = getSettingsState();
  const event = eventOf(m.source, m.trigger, m.kind);
  contacts.forEach((c, i) => {
    // Each person's own channel choices and quiet hours; emergencies reach everyone at once.
    const pref = preferenceFor(settings, c, event);
    const wanted = (ch: Channel) => m.emergency || ch === "voice" || !pref.channels || pref.channels.includes(ch);
    const planned = planChannels(c, m.channels);
    const plan = { ...planned, channels: planned.channels.filter(wanted) };
    let at = spreadSeconds ? addMinutes(sentAt, ((i / Math.max(1, contacts.length)) * spreadSeconds) / 60) : sentAt;
    if (pref.quiet && !m.emergency) at = releaseAt(at, { quietHours: pref.quiet }).at;
    for (const ch of plan.channels) {
      const rand = rngFor(`${m.id}|${c.id}|${ch}`);
      const sim = simulateDelivery(rand, {
        channel: ch,
        sentAt: at,
        now: FAR,
        readBias: readBiasAt(at),
        badNumber: (ch === "sms" || ch === "voice") && d.badNumbers.has(c.id),
        actionable: ACTIONABLE.includes(m.kind),
      });
      out.push({ messageId: m.id, contactId: c.id, name: c.name, phone: c.phone, channel: ch, history: sim.history, state: sim.state, reason: sim.reason, studentIds: c.studentIds });
      if (ch === "sms") credits += segments;
      if (ch === "voice") credits += 2;
      // App unread after N hours → SMS fallback (once, if they have a phone and no SMS already).
      if (ch === "app" && m.fallbackAfterHours !== null && !plan.channels.includes("sms") && wanted("sms") && c.phone && !c.optedOut.includes("sms")) {
        const readAt = sim.history.find((h) => h.state === "read")?.at ?? null;
        const due = fallbackDueAt(at, m.fallbackAfterHours, quietHours);
        // Still unread when the fallback is due (a failed app delivery falls back too).
        if (sim.state === "failed" || needsFallback(readAt && readAt <= due ? "read" : "delivered", at, m.fallbackAfterHours, due, quietHours)) {
          const fb = simulateDelivery(rngFor(`${m.id}|${c.id}|fb`), { channel: "sms", sentAt: due, now: FAR, readBias: readBiasAt(due), badNumber: d.badNumbers.has(c.id) });
          out.push({ messageId: m.id, contactId: c.id, name: c.name, phone: c.phone, channel: "sms", fallback: true, history: fb.history, state: fb.state, reason: fb.reason, studentIds: c.studentIds });
          credits += segments;
        }
      }
    }
  });
  m.recipientCount = contacts.length;
  m.credits = credits;
  return out;
}

export function recipientsOf(m: Message): Recipient[] {
  const s = db();
  if (m.status === "draft" || m.status === "scheduled" || m.status === "cancelled") return [];
  let list = s.recipients.get(m.id);
  if (!list) {
    list = materialise(m);
    s.recipients.set(m.id, list);
  }
  return list;
}

/** A recipient's state at `now` (the last lifecycle step that has happened). */
export function stateAt(r: Recipient, now = commNow()): DeliveryState | null {
  let cur: DeliveryState | null = null;
  for (const h of r.history) {
    if (h.at > now) break;
    cur = h.state;
  }
  return cur;
}

/** Recipients as they stand now (not-yet-sent fallbacks and future steps left out). */
export function liveRecipients(m: Message, now = commNow()): (Recipient & { state: DeliveryState })[] {
  const out: (Recipient & { state: DeliveryState })[] = [];
  for (const r of recipientsOf(m)) {
    const st = stateAt(r, now);
    if (st === null || (r.fallback && st === "queued")) continue;
    out.push({ ...r, state: st, reason: st === "failed" ? r.reason : undefined });
  }
  return out;
}

/** The message as it stands now: "sending" with progress until every recipient got it. */
export function messageNow(m: Message, now = commNow()): Message {
  if (m.status !== "sending" && m.status !== "sent") return m;
  const all = recipientsOf(m).filter((r) => !r.fallback);
  if (!all.length) return { ...m, status: "sent", progress: 1 };
  const done = all.filter((r) => {
    const st = stateAt(r, now);
    return st !== null && st !== "queued";
  }).length;
  const progress = done / all.length;
  return { ...m, status: progress >= 1 ? "sent" : "sending", progress };
}

/** Recipient-level funnel for one message. */
export const messageFunnel = (m: Message, now = commNow()) => funnelOf(liveRecipients(m, now), { acted: ACTIONABLE.includes(m.kind) });

/** Unique contacts reached / that read / that acted. */
export function peopleCounts(m: Message, now = commNow()) {
  const reached = new Set<string>();
  const read = new Set<string>();
  const acted = new Set<string>();
  for (const r of liveRecipients(m, now)) {
    if (r.state !== "failed") reached.add(r.contactId);
    if (r.state === "read" || r.state === "acted") read.add(r.contactId);
    if (r.state === "acted") acted.add(r.contactId);
  }
  return { recipients: m.recipientCount, reached: reached.size, read: read.size, acted: acted.size };
}

/** Moves scheduled messages whose time has come into the outbox. */
export function releaseDue(now = commNow()) {
  const s = db();
  let changed = false;
  for (const m of s.messages) {
    if (m.status === "scheduled" && m.scheduledAt && m.scheduledAt <= now) {
      m.status = "sent";
      m.sentAt = m.scheduledAt;
      const notice = m.noticeId ? s.notices.find((n) => n.id === m.noticeId) : null;
      if (notice && notice.status === "scheduled") {
        notice.status = "published";
        announceNotice(m);
      }
      changed = true;
    }
  }
  if (changed) touch();
}

/* ── Sending ──────────────────────────────────────────────────────────── */

/** Puts a message in the outbox. Quiet hours hold it until morning unless it's an emergency. */
export function createMessage(input: SendInput & { at?: string; createdBy?: string; id?: string; spreadSeconds?: number; live?: boolean }): Message {
  const s = db();
  const createdAt = input.live ? commNow() : (input.at ?? commNow());
  const due = input.scheduledAt ?? createdAt;
  // Emergencies skip quiet hours only while the school allows it (Settings › Messaging).
  const breaks = !!input.emergency && schoolSetting("messaging.emergencyOverride");
  const { at, held } = releaseAt(due, { emergency: breaks, quietHours: schoolQuietHours(), respect: input.emergency ? !breaks : (input.respectQuietHours ?? true) });
  // Seeded history is in the past; anything due after the clock waits in the queue.
  const future = at > commNow();
  const m: Message = {
    id: input.id ?? nextId("msg"),
    schoolId: currentSchoolId(),
    kind: input.kind ?? "message",
    source: input.source,
    trigger: input.trigger ?? "Manual",
    automationId: input.automationId ?? null,
    audience: input.audience,
    channels: input.channels,
    language: input.language ?? "per-parent",
    content: input.content,
    attachments: input.attachments ?? [],
    scheduledAt: future || held ? at : null,
    sentAt: input.draft || future ? null : at,
    createdAt,
    createdBy: input.createdBy ?? PRINCIPAL.name,
    respectQuietHours: input.respectQuietHours ?? true,
    fallbackAfterHours: input.fallbackAfterHours ?? null,
    status: input.draft ? "draft" : future ? "scheduled" : input.live ? "sending" : "sent",
    emergency: input.emergency ?? false,
    noticeId: input.noticeId ?? null,
    recipientCount: 0,
    credits: 0,
  };
  if (input.live && (m.status === "sending" || m.status === "sent")) {
    const recipients = materialise(m, input.spreadSeconds ?? 8);
    // Platform caps (Platform Settings → Limits) and the SMS kill switch (Feature Flags).
    assertPlatformCaps(m);
    // Counted against the plan's monthly SMS: refused as a whole at the limit.
    if (m.credits) assertPlanLimit("smsPerMonth", smsUsedThisMonth(), m.credits);
    // Priced at the platform's rate on the day it is sent; older sends keep their price.
    m.costPaisa = m.credits * platformSetting("sms.costPerSms", DEFAULT_SMS_PAISA);
    s.recipients.set(m.id, recipients);
    s.creditsSpent += m.credits;
  } else if (m.status !== "sent") {
    m.recipientCount = resolveAudience(m.audience, directory(), m.channels).contacts.length;
  }
  s.messages.unshift(m);
  touch();
  if (input.live && (m.status === "sending" || m.status === "sent")) {
    if (m.noticeId) {
      announceNotice(m);
      auditService.record({ module: "communication", area: "notices", action: "published", item: `Notice published: ${m.content.title}`, record: { module: "communication", type: "notice", id: m.noticeId, label: m.content.title, route: `/communication/notices?n=${m.noticeId}` }, meta: { channels: m.channels.join(", ") } });
    }
    const credits = smsBalance();
    if (m.credits && credits < schoolSetting("messaging.lowCreditThreshold")) emitNotification("sms-low", { id: `sms:${commToday()}`, auto: "Credits below the limit", data: { credits: formatNumber(credits) } });
  }
  return m;
}

/** People with an account who are in a notice's audience see it in the app too. */
function announceNotice(m: Message) {
  const contactIds = resolveAudience(m.audience, directory(), m.channels).contacts.map((c) => c.id);
  emitNotification("notice-published", { id: m.noticeId!, to: { contactIds }, data: { title: m.content.title, audience: m.audience.label } });
}

/** The rate seeded history was charged at (Platform Settings → SMS → Cost per SMS default). */
export const DEFAULT_SMS_PAISA = 60;

/** Refuses a send over the platform's caps, or SMS while the platform has SMS switched off. */
function assertPlatformCaps(m: Message) {
  if (m.credits && platformFlagAllows("sms-gateway-off") === false) throw new ServiceError("SMS sending is paused by the platform for now. Send by app or email, or try again later.");
  const bulk = platformSetting("limits.bulkMaxRecipients", 3000);
  if (m.recipientCount > bulk) throw new ServiceError(`One message can go to at most ${formatNumber(bulk)} people. Split the audience into smaller groups.`);
  const cap = platformSetting("limits.smsDailyCap", 5000);
  if (m.credits && smsUsedToday() + m.credits > cap) throw new ServiceError(`This would pass today's safety limit of ${formatNumber(cap)} SMS credits. Try again tomorrow, or ask support to raise it.`);
}

/** SMS credits this school has used today. */
export function smsUsedToday(): number {
  const today = commToday();
  return db().messages.reduce((n, m) => n + (m.sentAt?.startsWith(today) ? m.credits : 0), 0);
}

/** What this month's SMS cost, in paisa (each send at the price it was charged). */
export function smsSpentThisMonthPaisa(): number {
  const month = commToday().slice(0, 7);
  return db().messages.reduce((n, m) => n + (m.sentAt?.startsWith(month) ? (m.costPaisa ?? m.credits * DEFAULT_SMS_PAISA) : 0), 0);
}

/** SMS credits this school has used in the current month. */
export function smsUsedThisMonth(): number {
  const month = commToday().slice(0, 7);
  return db().messages.reduce((n, m) => n + (m.sentAt?.startsWith(month) ? m.credits : 0), 0);
}

/** The one entry point every module uses to send (attendance alerts, fee reminders, exam notices…). */
export function send(input: SendInput & { createdBy?: string }): Message {
  return createMessage({ ...input, live: true });
}

/* ── Seed ─────────────────────────────────────────────────────────────── */

const people = (ids: string[]): AudienceRule[] => [{ kind: "people", ids }];
function pickContacts(key: string, pool: Contact[], n: number): string[] {
  const rand = rngFor(key);
  const out = new Set<string>();
  for (let i = 0; i < n * 4 && out.size < Math.min(n, pool.length); i++) out.add(pool[Math.floor(rand() * pool.length)].id);
  return [...out];
}

function automationHistory(s: CommState) {
  const d = dir();
  const parents = d.contacts.filter((c) => c.role === "parents" && !c.secondary);
  const withEmail = parents.filter((c) => c.email);
  const teachers = d.contacts.filter((c) => c.role === "teachers");
  const days = workingDays("2025-11-01", COMM_TODAY, s.holidays);
  const mk = (id: string, automationId: string, at: string, kind: MessageKind, rules: AudienceRule[], label: string, channels: Channel[], title: string, body: string, source: SourceModule) => {
    const auto = s.automations.find((a) => a.id === automationId);
    createMessage({ id, at, kind, source, trigger: auto?.name ?? "Automation", automationId, audience: audienceOf(rules, label, "static"), channels, content: { title, body }, createdBy: "Automation" });
  };
  for (const day of days) {
    const rand = rngFor(`comm-day-${day}`);
    const absentees = pickContacts(`abs-${day}`, parents, 22 + Math.floor(rand() * 13));
    mk(`msg-abs-${day}`, "auto-absent", stampAt(day, "09:20"), "alert", people(absentees), "Parents of absent students", ["app", "sms"], "Absence alert", `Dear Parent, your child was absent today. Please send a message if this was expected. ${smsSignature()}`, "attendance");
    const alerts = pickContacts(`ta-${day}`, teachers, 1 + Math.floor(rand() * 3));
    mk(`msg-ta-${day}`, "auto-teacher-alert", stampAt(day, "09:35"), "alert", people(alerts), "Class teachers", ["app"], "Absent 3+ days", "A student in your class has been absent for 3 days in a row. Please call the family.", "attendance");
    const bdays = pickContacts(`bd-${day}`, parents, 2 + Math.floor(rand() * 3));
    mk(`msg-bd-${day}`, "auto-birthday", stampAt(day, "10:00"), "message", people(bdays), "Birthday families", ["app"], "Happy birthday!", `Happy birthday! Everyone at ${schoolName()} wishes your child a wonderful year ahead. 🎂`, "students");
    if (weekdayOf(day) === 5) {
      mk(`msg-wk-${day}`, "auto-weekly", stampAt(day, "16:00"), "message", people(pickContacts(`wk-${day}`, withEmail, 90)), "Parents (email)", ["email"], "Weekly attendance summary", "This week's attendance summary for your child is attached.", "attendance");
    }
  }
  const dues: AudienceRule[] = [{ kind: "has-dues" }];
  mk("msg-fee-1108", "auto-fee", "2025-11-08T08:00:00", "reminder", dues, "Parents with fees due", ["sms"], "Fee reminder", `Dear Parent, fees for Kartik are due in 3 days. Please pay at the earliest to avoid a late fee. ${smsSignature()}`, "finance");
  mk("msg-results-1120", "auto-results", "2025-11-20T14:00:00", "announcement", [{ kind: "class", role: "parents", grade: 9 }, { kind: "class", role: "parents", grade: 10 }], "Classes 9–10 parents", ["app"], "Class test results published", "Class test results for Classes 9 and 10 are out. Open the app to see them.", "exams");
  mk("msg-tt-1118", "auto-timetable", "2025-11-18T10:00:00", "announcement", [{ kind: "role", role: "teachers" }], "All teachers", ["app"], "Timetable v4 published", "Timetable version 4 is live from Sunday. Open the app to see your periods.", "timetable");
  mk("msg-tt-1125", "auto-timetable", "2025-11-25T07:45:00", "announcement", people(pickContacts("tt-1125", teachers, 6)), "Affected teachers", ["app"], "Substitutions today", "You have a substitution period today. Check the timetable in the app.", "timetable");
  mk("msg-ev-1120", "auto-event", "2025-11-20T09:00:00", "reminder", [{ kind: "class", role: "students", grade: 8 }, { kind: "class", role: "students", grade: 9 }, { kind: "class", role: "students", grade: 10 }], "Classes 8–10", ["app", "sms"], "Inter-school Quiz tomorrow", "Reminder: the Inter-school Quiz is tomorrow at 11 AM in the main hall.", "calendar");
  mk("msg-ev-1114", "auto-event", "2025-11-14T09:00:00", "reminder", [{ kind: "role", role: "teachers" }], "All teachers", ["app", "sms"], "Training workshop tomorrow", "Reminder: the teacher training workshop is tomorrow at 10 AM.", "calendar");
  for (const [i, day] of ["2025-11-03", "2025-11-10", "2025-11-19"].entries()) {
    mk(`msg-adm-${day}`, "auto-admission", stampAt(day, "17:00"), "message", people(pickContacts(`adm-${day}`, parents, 1 + i)), "New families", ["app"], `Welcome to ${schoolName()}`, `Welcome to ${schoolName()}! Download the parent app: ${emailDomain()}/app`, "admissions");
  }
  // Tomorrow 9 AM: the PTM reminder waits in the queue.
  const ev = s.automations.find((a) => a.id === "auto-event");
  createMessage({ id: "msg-ev-1127", at: commNow(), scheduledAt: "2025-11-27T09:00:00", kind: "reminder", source: "calendar", trigger: ev?.name ?? "Event in 1 day", automationId: "auto-event", audience: audienceOf([{ kind: "class", role: "parents", grade: 6 }, { kind: "class", role: "parents", grade: 7 }, { kind: "class", role: "parents", grade: 8 }], "Classes 6–8 parents"), channels: ["app", "sms"], content: { title: "PTM tomorrow at 2 PM", body: "Reminder: the Parent-Teacher Meeting is tomorrow at 2:00 PM in the auditorium." }, createdBy: "Automation" });
}

function seedNotices(s: CommState) {
  for (const n of localise(SEED_NOTICES)) {
    const audience = audienceOf(n.rules, n.audienceLabel);
    const notice: Notice = {
      id: n.id,
      title: n.title,
      body: n.body,
      bodyNe: n.bodyNe,
      category: n.category,
      audience,
      channels: n.channels,
      status: n.status,
      pinned: !!n.pinned,
      publishAt: n.publishAt,
      expiresAt: n.expiresAt ?? null,
      author: n.author,
      attachments: n.attachment ? [{ id: `att-${n.id}`, ...n.attachment }] : [],
      requireAck: !!n.requireAck,
      rsvp: !!n.rsvp,
      rsvpCount: 0,
      recipientCount: 0,
      readCount: 0,
      ackCount: 0,
      messageId: null,
      eventId: n.eventId ?? null,
    };
    if (n.status !== "draft") {
      const m = createMessage({
        id: `msg-${n.id}`,
        at: n.status === "scheduled" ? commNow() : n.publishAt,
        scheduledAt: n.status === "scheduled" ? n.publishAt : null,
        kind: n.category === "emergency" ? "alert" : "notice",
        source: "communication",
        trigger: "Notice",
        audience,
        channels: n.channels,
        content: { title: n.title, body: n.body, bodyNe: n.bodyNe },
        attachments: notice.attachments,
        fallbackAfterHours: n.fallback ? 2 : null,
        emergency: n.category === "emergency",
        respectQuietHours: n.category !== "emergency",
        noticeId: n.id,
        createdBy: n.author,
      });
      notice.messageId = m.id;
    }
    s.notices.push(notice);
  }
}

function seedCampaigns(s: CommState) {
  for (const c of localise(SEED_CAMPAIGNS)) {
    const audience = audienceOf(c.rules, c.audienceLabel);
    const content = { title: c.title, body: c.body, sms: c.sms };
    if (c.status === "sending") createMessage({ id: c.id, kind: c.kind, source: "communication", audience, channels: c.channels, content, live: true, spreadSeconds: 45 });
    else createMessage({ id: c.id, at: c.at ?? commNow(), kind: c.kind, source: "communication", audience, channels: c.channels, content, draft: c.status === "draft" });
  }
  void s;
}

function seedEvents(s: CommState) {
  const d = dir();
  const staff = getStaffFacts();
  const teacherByName = (name: string) => d.contacts.find((c) => c.role === "teachers" && c.name.endsWith(name)) ?? null;
  for (const e of localise(SEED_EVENTS)) {
    const organiser = teacherByName(e.organiser);
    const audience = audienceOf(e.rules, e.audienceLabel);
    const parents = resolveAudience({ rules: [{ kind: "role", role: "parents" }] }, directory()).contacts.length;
    const r = rngFor(`comm-ev-${e.id}`);
    const going = Math.round(parents * (0.6 + r() * 0.05));
    const notGoing = Math.round(parents * 0.05);
    s.events.push({
      id: e.id,
      title: e.title,
      category: e.category,
      start: e.start,
      end: e.end ?? e.start,
      startTime: e.startTime ?? null,
      endTime: e.endTime ?? null,
      location: e.location,
      description: e.description,
      audience,
      organiserId: organiser?.id ?? null,
      organiserName: organiser?.name.replace(/^(Mr|Ms|Mrs|Dr)\.? /, "") ?? e.organiser,
      rsvp: e.rsvp ? { enabled: true, going: e.id === "ev-sports" ? going : 0, notGoing: e.id === "ev-sports" ? notGoing : 0, noReply: e.id === "ev-sports" ? parents - going - notGoing : 0 } : null,
      consent: e.consent ? { required: true, signed: 0, total: 0, byGroup: [] } : null,
      reminders:
        e.id === "ev-sports"
          ? [
              { id: "rm-1", label: "Announced", at: "2025-11-20T10:00:00", status: "sent", messageId: null },
              { id: "rm-2", label: "Reminder", at: "2025-12-09T09:00:00", status: "scheduled", messageId: null },
              { id: "rm-3", label: "Day-before", at: "2025-12-11T09:00:00", status: "scheduled", messageId: null },
              { id: "rm-4", label: "Morning-of", at: "2025-12-12T07:00:00", status: "scheduled", messageId: null },
            ]
          : [],
      checklist: (e.checklist ?? []).map((c, i) => {
        const who = c.assignee ? teacherByName(c.assignee) : null;
        return { id: `${e.id}-ck-${i}`, label: c.label, done: c.done, assigneeId: who?.id ?? null, assigneeName: who?.name ?? c.assignee ?? null };
      }),
      volunteers: { count: e.volunteers ?? 0, names: e.volunteers ? pickContacts(`vol-${e.id}`, d.contacts.filter((c) => c.role === "parents" && !c.secondary), e.volunteers).map((id) => d.byId.get(id)?.name ?? "") : [] },
      schedule: e.schedule ?? [],
      effects: e.effects ?? {},
      holidayId: null,
      expected: e.expected,
    });
  }
  void staff;
}

/** Consent slips: signed per student, by class group (deterministic). */
function seedConsent(s: CommState) {
  const ev = s.events.find((e) => e.id === "ev-sports");
  if (!ev?.consent) return;
  const d = dir();
  const groups = [
    { label: "1–5", from: 1, to: 5, rate: 0.7 },
    { label: "6–8", from: 6, to: 8, rate: 0.78 },
    { label: "9–10", from: 9, to: 10, rate: 0.67 },
  ];
  let signed = 0;
  let total = 0;
  const unsigned: string[] = [];
  const byGroup = groups.map((g) => {
    const ids = [...d.gradeOf.entries()].filter(([, gr]) => gr >= g.from && gr <= g.to).map(([id]) => id);
    const yes = ids.filter((id) => rngFor(`consent-${id}`)() < g.rate);
    unsigned.push(...ids.filter((id) => !yes.includes(id)));
    signed += yes.length;
    total += ids.length;
    return { label: g.label, pct: ids.length ? Math.round((yes.length / ids.length) * 100) : 0 };
  });
  s.consentUnsigned.set(ev.id, unsigned);
  ev.consent = { required: true, signed, total, byGroup: byGroup.filter((g) => g.label !== "1–5") };
}

function seedConversations(s: CommState) {
  const d = dir();
  const roster = getRosterFacts();
  const staff = getStaffFacts();
  const now = commNow();
  const school = seedProfile();
  // Other schools: the threads speak of their own students.
  const named = (text: string, first: string) => (school.pinned ? text : text.replace(/\b(Aarav|Sandeep|Ananya|Diya|Rohan|Aayush|Meera|Sita|Anita)\b/g, first));
  for (const c of SEED_CONVERSATIONS) {
    const sectionId = school.pinned ? c.student.sectionId : seedSection(c.student.sectionId);
    const list = roster.rosterOf(sectionId);
    const st = (c.student.name && list.find((x) => x.name === c.student.name)) || list.find((x) => x.hasProfile) || list[0];
    if (!st) continue;
    const parent = d.byId.get(d.parentOf.get(st.id) ?? "");
    if (!parent) continue;
    const msgs: ConversationMessage[] = c.thread.map(([from, minsAgo, body, read], i) => ({
      id: `${c.id}-m${i}`,
      conversationId: c.id,
      from,
      authorName: from === "parent" ? parent.name : PRINCIPAL.name,
      body: named(body, st.name.split(" ")[0]),
      at: addMinutes(now, -minsAgo),
      read: from === "staff" ? true : !!read || !!c.resolved,
      channel: "app",
    }));
    const last = msgs[msgs.length - 1];
    const ct = c.assignClassTeacher ? staff.classTeacherOf(st.sectionId) : null;
    const lastParent = [...msgs].reverse().find((m) => m.from === "parent");
    const unanswered = last.from === "parent" && !c.resolved;
    s.convMessages.push(...msgs);
    s.conversations.push({
      id: c.id,
      contactId: parent.id,
      parentName: parent.name,
      studentId: st.id,
      studentName: st.name,
      classLabel: d.sectionLabel.get(st.sectionId)?.replace(/^Class /, "") ?? "",
      tags: c.tags,
      assigneeId: ct?.id ?? null,
      assigneeName: ct?.name ?? null,
      urgent: !!c.urgent,
      toneFlag: c.upset ? "upset" : null,
      unread: msgs.filter((m) => m.from === "parent" && !m.read).length,
      status: c.resolved ? "resolved" : "open",
      lastMessageAt: last.at,
      lastMessage: last.body,
      slaDueAt: unanswered && lastParent ? addMinutes(lastParent.at, 4 * 60) : null,
      channel: "app",
    });
  }
  const open = s.conversations.filter((c) => c.status === "open");
  s.arrivals = [
    { conversationId: open[1]?.id ?? "", text: "He is feeling better now, thank you for checking." },
    { conversationId: open[0]?.id ?? "", text: "Also, could you share the PTM time slot for Class 8?" },
    { conversationId: open[3]?.id ?? "", text: "Any update on the bus timing? It's late again today." },
  ].filter((a) => a.conversationId);
}

function seedSurveys(s: CommState) {
  const d = dir();
  for (const sv of localise(SEED_SURVEYS)) {
    const audience = audienceOf(sv.rules, sv.audienceLabel);
    const reached = resolveAudience(audience, directory()).contacts;
    const n = Math.round(reached.length * sv.targetRate);
    const means: Record<string, number> = { teaching: 4.6, communication: 4.3, safety: 4.7, facilities: 3.9, fees: 3.8, punctual: 3.4, driver: 4.2, taste: 3.7, workload: 3.2, support: 3.9 };
    for (let i = 0; i < n; i++) {
      const who = reached[Math.floor((i * reached.length) / Math.max(1, n))];
      const r = rngFor(`sv-${sv.id}-${who.id}`);
      const answers: Record<string, number | string> = {};
      for (const q of sv.questions) {
        if (q.type === "rating") {
          const mean = means[q.id] ?? 4;
          answers[q.id] = Math.max(1, Math.min(5, Math.round(mean + (r() - 0.5) * 1.6 + (r() - 0.5) * 0.8)));
        } else if (q.type === "choice" && q.options) answers[q.id] = q.options[Math.floor(r() * q.options.length)];
      }
      const comment = r() < 0.12 ? SURVEY_COMMENTS[Math.floor(r() * SURVEY_COMMENTS.length)] : null;
      const sectionId = d.sectionOf.get(who.studentIds[0] ?? "") ?? null;
      s.responses.push({
        id: `rs-${sv.id}-${i}`,
        surveyId: sv.id,
        respondentId: sv.anonymous ? null : who.id,
        sectionLabel: sectionId ? (d.sectionLabel.get(sectionId)?.replace(/^Class /, "") ?? null) : null,
        at: addMinutes(stampAt(sv.opensAt, "09:00"), Math.floor(r() * 60 * 24 * 14)),
        answers,
        comment: comment?.text,
        sentiment: comment?.sentiment,
      });
    }
    s.surveys.push({ id: sv.id, title: sv.title, audience, audienceKind: sv.audienceKind, anonymous: sv.anonymous, status: sv.status, opensAt: sv.opensAt, closesAt: sv.closesAt, questions: sv.questions, invited: reached.length, responses: n, icon: sv.icon });
  }
}

/** A new school starts with the template's holidays. */
const schoolHolidays = () => {
  const ids = seedProfile().templates?.holidayIds;
  return ids ? SEED_HOLIDAYS.filter((h) => ids.includes(h.id)) : SEED_HOLIDAYS;
};

function seed(): CommState {
  const s: CommState = {
    seq: 100,
    version: 0,
    messages: [],
    recipients: new Map(),
    notices: [],
    conversations: [],
    convMessages: [],
    templates: SEED_TEMPLATES.filter((t) => seedProfile().templates?.messageTemplateIds.includes(t.id) ?? true).map((t) => ({ ...t, body: { ...t.body } })),
    automations: SEED_AUTOMATIONS.map((a) => ({ ...a })),
    events: [],
    holidays: schoolHolidays().map((h) => ({ ...h, bsLabel: h.bsLabel || bsRangeLabel(h.from, h.to) })),
    closures: schoolHolidays().filter((h) => h.type === "closure").map((h) => ({ date: h.from, reason: h.closureReason ?? "other", sendAlert: true })),
    surveys: [],
    responses: [],
    creditsSpent: 0,
    creditsBought: 0,
    consentUnsigned: new Map(),
    arrivals: [],
    lastArrivalAt: Date.now(),
  };
  state = s; // services called while seeding read the store
  // A new school has the templates, automations and holidays, and no history.
  if (seedProfile().empty) return s;
  automationHistory(s);
  seedNotices(s);
  seedCampaigns(s);
  seedEvents(s);
  seedConsent(s);
  seedConversations(s);
  seedSurveys(s);
  s.messages.sort((a, b) => (b.sentAt ?? b.scheduledAt ?? b.createdAt).localeCompare(a.sentAt ?? a.scheduledAt ?? a.createdAt));
  return s;
}

/* ── Shared derivations ───────────────────────────────────────────────── */

/** Messages that went out (sent or sending) between two stamps. */
export function sentBetween(from: string, to: string = commNow()): Message[] {
  releaseDue();
  return db().messages.filter((m) => (m.status === "sent" || m.status === "sending") && m.sentAt && m.sentAt >= from && m.sentAt <= to);
}

/** Every delivery (recipient × channel) that has gone out between two stamps. */
export function deliveriesBetween(from: string, to: string = commNow()) {
  return sentBetween(addDays(from.slice(0, 10), -1) + "T00:00:00", to).flatMap((m) =>
    liveRecipients(m, to)
      .filter((r) => (r.history[1]?.at ?? r.history[0].at) >= from)
      .map((r) => ({ ...r, message: m })),
  );
}

export function smsBalance() {
  return SMS_CREDITS_START - db().creditsSpent + db().creditsBought;
}

export function daysOf(from: string, to: string) {
  return eachDay(from, to);
}

/** Backup and restore (Settings › Data & Backup). */
export const commSnapshot = {
  read: () => db(),
  write(data: unknown) {
    state = data as CommState;
    dirCache = null;
    dirFacts = null;
    touch();
  },
};
