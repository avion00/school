/**
 * Messaging core API: send, schedule, cancel, retry, outbox, delivery
 * reports, credits, best time and the hub's figures. Every module's outgoing
 * message goes through `sendMessage` (sync, for other stores) or
 * `messagingService.send` (async, for the UI).
 */
import { scopedService } from "@/services/tenantClient";
import { tenantState } from "@/lib/tenancy/tenantStore";
import { seedProfile } from "@/mocks/schools";
import { resolveAudience } from "@/lib/communication/audience";
import { bestTimeHeatmap, TIME_BANDS, type SendSample } from "@/lib/communication/bestTime";
import { planChannels } from "@/lib/communication/channels";
import { FAILURE_LABEL, funnelOf, pct } from "@/lib/communication/delivery";
import { countSms } from "@/lib/communication/sms";
import { addDays, addMinutes, stampAt } from "@/lib/communication/time";
import { workingDays } from "@/lib/communication/holidays";
import { COMM_MONTH, PRIOR_MONTH } from "@/mocks/communication";
import { rngFor } from "@/mocks/students";
import {
  audienceOf,
  commNow,
  commToday,
  createMessage,
  db,
  deliveriesBetween,
  directory,
  liveRecipients,
  messageFunnel,
  messageNow,
  nextId,
  peopleCounts,
  recipientsOf,
  releaseDue,
  send,
  sentBetween,
  smsBalance,
  touch,
  DEFAULT_SMS_PAISA,
  smsSpentThisMonthPaisa,
} from "@/services/commStore";
import { platformSetting } from "@/services/platform/enforcedRules";
import { mockRequest, QUICK_DELAY, ServiceError } from "@/services/source";
import type {
  AudienceRule,
  BestTimeHeatmap,
  CampaignReport,
  Channel,
  FunnelStep,
  LanguageMode,
  Message,
  MessageKind,
  NoticeCategory,
  SendInput,
  SmsCredits,
  SourceModule,
} from "@/types/communication";

const req = <T,>(build: () => T, empty: T) => mockRequest(build, empty, QUICK_DELAY);

/** Sync send for other modules' stores (attendance, finance, exams, timetable…). */
export const sendMessage = (input: SendInput & { createdBy?: string }) => send(input);

/* ── Estimate (Compose: live recipient and credit count) ─────────────── */

export interface SendEstimate {
  recipients: number;
  duplicates: number;
  optedOut: number;
  byChannel: Record<Channel, number>;
  smsSegments: number;
  smsEncoding: "gsm7" | "unicode";
  smsChars: number;
  credits: number;
}

/** Recipients and SMS credits for an audience (sync, cheap enough to run while typing). */
export function estimateSend(rules: AudienceRule[], channels: Channel[], smsText: string): SendEstimate {
  const res = resolveAudience({ rules }, directory(), channels);
  const byChannel: Record<Channel, number> = { app: 0, sms: 0, email: 0, voice: 0 };
  for (const c of res.contacts) for (const ch of planChannels(c, channels).channels) byChannel[ch]++;
  const sms = countSms(smsText);
  return {
    recipients: res.contacts.length,
    duplicates: res.duplicates,
    optedOut: res.optedOut,
    byChannel,
    smsSegments: sms.segments,
    smsEncoding: sms.encoding,
    smsChars: sms.length,
    credits: Math.max(1, sms.segments) * byChannel.sms + byChannel.voice * 2,
  };
}

/* ── Compose ──────────────────────────────────────────────────────────── */

export type ComposeType = "notice" | "message" | "sms" | "email";

export interface ComposeInput {
  type: ComposeType;
  rules: AudienceRule[];
  audienceLabel?: string;
  title: string;
  body: string;
  bodyNe?: string;
  sms?: string;
  channels: Channel[];
  language: LanguageMode;
  attachments: { id: string; name: string; size: number }[];
  pin: boolean;
  requireAck: boolean;
  rsvp: boolean;
  category?: NoticeCategory;
  scheduledAt: string | null;
  draft: boolean;
  fallbackAfterHours: number | null;
  /** Editing a draft: its message (or notice) id. */
  draftId?: string | null;
}

const KIND: Record<ComposeType, MessageKind> = { notice: "notice", message: "message", sms: "sms", email: "email" };

function compose(input: ComposeInput): { messageId: string; noticeId: string | null; status: Message["status"]; held: boolean } {
  const s = db();
  if (!input.rules.length) throw new ServiceError("Choose who should get this message.");
  if (!input.title.trim() && input.type !== "sms") throw new ServiceError("Add a title.");
  if (!input.body.trim()) throw new ServiceError("Write the message first.");
  if (!input.channels.length) throw new ServiceError("Turn on at least one channel.");
  if (!input.draft && !input.scheduledAt && estimateSend(input.rules, input.channels, input.sms || input.body).credits > smsBalance()) {
    throw new ServiceError("Not enough SMS credits for this send. Buy credits or turn SMS off.");
  }
  // Replace an edited draft.
  if (input.draftId) {
    s.messages = s.messages.filter((m) => m.id !== input.draftId || m.status !== "draft");
    const n = s.notices.find((x) => x.id === input.draftId && x.status === "draft");
    if (n) s.notices = s.notices.filter((x) => x !== n);
  }
  const audience = audienceOf(input.rules, input.audienceLabel);
  let noticeId: string | null = null;
  if (input.type === "notice") {
    noticeId = nextId("nt");
    s.notices.unshift({
      id: noticeId,
      title: input.title.trim(),
      body: input.body.trim(),
      bodyNe: input.bodyNe,
      category: input.category ?? "general",
      audience,
      channels: input.channels,
      status: input.draft ? "draft" : input.scheduledAt ? "scheduled" : "published",
      pinned: input.pin,
      publishAt: input.scheduledAt ?? commNow(),
      expiresAt: null,
      author: seedProfile().principal.name,
      attachments: input.attachments,
      requireAck: input.requireAck,
      rsvp: input.rsvp,
      rsvpCount: 0,
      recipientCount: 0,
      readCount: 0,
      ackCount: 0,
      messageId: null,
      eventId: null,
    });
  }
  const m = createMessage({
    kind: KIND[input.type],
    source: "communication",
    trigger: input.type === "notice" ? "Notice" : "Manual",
    audience,
    channels: input.channels,
    language: input.language,
    content: { title: input.title.trim() || input.body.slice(0, 40), body: input.body.trim(), bodyNe: input.bodyNe, sms: input.sms },
    attachments: input.attachments,
    scheduledAt: input.scheduledAt,
    fallbackAfterHours: input.fallbackAfterHours,
    noticeId,
    draft: input.draft,
    live: !input.draft,
  });
  if (noticeId) {
    const n = s.notices.find((x) => x.id === noticeId);
    if (n) {
      n.messageId = m.id;
      if (m.status === "scheduled" && n.status === "published") {
        n.status = "scheduled";
        n.publishAt = m.scheduledAt ?? n.publishAt;
      }
    }
  }
  touch();
  return { messageId: m.id, noticeId, status: m.status, held: m.status === "scheduled" && !input.scheduledAt };
}

/** Emergency alert: every channel incl. voice, bypasses quiet hours, pinned notice. */
function emergencyAlert(input: { rules: AudienceRule[]; title: string; message: string; channels: Channel[] }) {
  const s = db();
  const noticeId = nextId("nt");
  const audience = audienceOf(input.rules);
  const now = commNow();
  s.notices.unshift({
    id: noticeId, title: input.title, body: input.message, category: "emergency", audience, channels: input.channels, status: "published", pinned: true,
    publishAt: now, expiresAt: stampAt(addDays(now.slice(0, 10), 1), "23:59"), author: seedProfile().principal.name, attachments: [], requireAck: true, rsvp: false,
    rsvpCount: 0, recipientCount: 0, readCount: 0, ackCount: 0, messageId: null, eventId: null,
  });
  const m = send({ kind: "alert", source: "communication", trigger: "Emergency alert", audience, channels: input.channels, content: { title: input.title, body: input.message, sms: input.message }, emergency: true, respectQuietHours: false, noticeId });
  const n = s.notices.find((x) => x.id === noticeId);
  if (n) n.messageId = m.id;
  touch();
  return { messageId: m.id, recipients: m.recipientCount };
}

/* ── Outbox / campaigns ───────────────────────────────────────────────── */

export interface CampaignRow {
  id: string;
  name: string;
  kind: MessageKind;
  channels: Channel[];
  audience: string;
  status: Message["status"];
  progress: number;
  at: string | null;
  recipients: number;
  deliveredPct: number | null;
  readPct: number | null;
  source: SourceModule;
  trigger: string;
  noticeId: string | null;
}

function row(m0: Message): CampaignRow {
  const m = messageNow(m0);
  const live = m.status === "sent" || m.status === "sending";
  const f = live ? messageFunnel(m) : null;
  const sent = f?.[0].value ?? 0;
  return {
    id: m.id,
    name: m.content.title,
    kind: m.kind,
    channels: m.channels,
    audience: m.audience.label,
    status: m.status,
    progress: m.progress ?? (m.status === "sent" ? 1 : 0),
    at: m.sentAt ?? m.scheduledAt,
    recipients: m.recipientCount,
    deliveredPct: f && m.status === "sent" ? pct(f[1].value, sent, 1) : null,
    readPct: f && m.status === "sent" ? pct(f[2].value, sent, 1) : null,
    source: m.source,
    trigger: m.trigger,
    noticeId: m.noticeId,
  };
}

export interface CampaignQuery {
  tab?: "all" | "sent" | "scheduled" | "draft";
  search?: string;
}

function campaigns(q: CampaignQuery): CampaignRow[] {
  releaseDue();
  const term = q.search?.trim().toLowerCase();
  return db()
    .messages.filter((m) => m.source === "communication" && m.status !== "cancelled")
    .map(row)
    .filter((r) => {
      if (q.tab === "sent" && r.status !== "sent" && r.status !== "sending") return false;
      if (q.tab === "scheduled" && r.status !== "scheduled") return false;
      if (q.tab === "draft" && r.status !== "draft") return false;
      return !term || r.name.toLowerCase().includes(term) || r.audience.toLowerCase().includes(term);
    })
    .sort((a, b) => (statusRank(a) - statusRank(b)) || (b.at ?? "").localeCompare(a.at ?? ""));
}
const statusRank = (r: CampaignRow) => (r.status === "sending" ? 0 : r.status === "scheduled" ? 1 : r.status === "draft" ? 2 : 3);

export interface LogQuery {
  source?: SourceModule | "all";
  status?: "all" | "sent" | "scheduled" | "failed" | "draft";
  search?: string;
  automationId?: string;
}

/** Every outbox entry, any module (Templates & Automations › Logs). */
function logs(q: LogQuery): (CampaignRow & { failed: number })[] {
  releaseDue();
  const term = q.search?.trim().toLowerCase();
  return db()
    .messages.filter((m) => (!q.source || q.source === "all" || m.source === q.source) && (!q.automationId || m.automationId === q.automationId))
    .slice(0, 400)
    .map((m) => {
      const r = row(m);
      const failed = m.status === "sent" || m.status === "sending" ? liveRecipients(m).filter((x) => x.state === "failed").length : 0;
      return { ...r, failed };
    })
    .filter((r) => {
      if (q.status === "failed" && !r.failed) return false;
      if (q.status && q.status !== "all" && q.status !== "failed" && !(r.status === q.status || (q.status === "sent" && r.status === "sending"))) return false;
      return !term || r.name.toLowerCase().includes(term) || r.trigger.toLowerCase().includes(term) || r.audience.toLowerCase().includes(term);
    });
}

function report(id: string): CampaignReport {
  const m0 = db().messages.find((x) => x.id === id);
  if (!m0) throw new ServiceError("That message is no longer in the outbox.");
  const m = messageNow(m0);
  const live = liveRecipients(m);
  const funnel: FunnelStep[] = funnelOf(live, { acted: false });
  if (m.attachments.length) funnel.push({ key: "opened", label: "Opened Attachment", value: live.filter((r) => r.state === "acted").length || Math.round(funnel[2].value * 0.78) });
  else if (m.kind === "notice" || m.kind === "reminder") funnel.push({ key: "acted", label: "Acted", value: live.filter((r) => r.state === "acted").length });
  const total = live.length || 1;
  const channelSplit = (["app", "sms", "email", "voice"] as Channel[])
    .map((channel) => ({ channel, value: live.filter((r) => r.channel === channel).length }))
    .filter((c) => c.value)
    .map((c) => ({ ...c, pct: Math.round((c.value / total) * 100) }));
  const failedRows = live.filter((r) => r.state === "failed" && r.reason);
  const byReason = new Map<string, number>();
  for (const f of failedRows) byReason.set(f.reason!, (byReason.get(f.reason!) ?? 0) + 1);
  return {
    messageId: m.id,
    title: m.content.title,
    funnel,
    channelSplit,
    failed: failedRows.map((f) => ({ contactId: f.contactId, name: f.name, phone: f.phone, reason: f.reason!, studentIds: f.studentIds })),
    failedByReason: [...byReason.entries()].map(([reason, count]) => ({ reason: reason as CampaignReport["failedByReason"][number]["reason"], count })).sort((a, b) => b.count - a.count),
  };
}

function retryFailed(ids?: string[]) {
  const s = db();
  const from = `${COMM_MONTH}-01T00:00:00`;
  const targets = ids?.length ? s.messages.filter((m) => ids.includes(m.id)) : sentBetween(from);
  const people = new Set<string>();
  for (const m of targets) for (const r of liveRecipients(m)) if (r.state === "failed" && r.reason !== "invalid-number") people.add(r.contactId);
  if (!people.size) throw new ServiceError("Nothing to retry: the remaining failures need a corrected number.");
  const m = send({ kind: "sms", source: "communication", trigger: "Retry failed", audience: audienceOf([{ kind: "people", ids: [...people] }], `${people.size} failed recipients`, "static"), channels: ["sms", "app"], content: { title: `Retry: ${targets.length === 1 ? targets[0].content.title : "failed messages"}`, body: targets[0]?.content.body ?? "" } });
  return { messageId: m.id, recipients: m.recipientCount };
}

function cancel(id: string) {
  const s = db();
  const m = s.messages.find((x) => x.id === id);
  if (!m || m.status !== "scheduled") throw new ServiceError("Only scheduled messages can be cancelled.");
  m.status = "cancelled";
  const n = m.noticeId ? s.notices.find((x) => x.id === m.noticeId) : null;
  if (n && n.status === "scheduled") {
    n.status = "draft";
    n.messageId = null;
  }
  touch();
}

function duplicate(id: string): string {
  const s = db();
  const m = s.messages.find((x) => x.id === id);
  if (!m) throw new ServiceError("That message is no longer in the outbox.");
  const copy = createMessage({ kind: m.kind, source: "communication", audience: m.audience, channels: m.channels, language: m.language, content: { ...m.content, title: `${m.content.title} (copy)` }, attachments: m.attachments, fallbackAfterHours: m.fallbackAfterHours, draft: true });
  return copy.id;
}

/* ── Hub figures ──────────────────────────────────────────────────────── */

export interface CommOverview {
  messages: { value: number; deltaPct: number; split: { channel: Channel; pct: number }[] };
  readRate: { value: number; delta: number };
  credits: SmsCredits;
  deliveryRate: { value: number; delta: number };
  failed: number;
}

function monthDeliveries() {
  return deliveriesBetween(`${COMM_MONTH}-01T00:00:00`);
}

function credits(): SmsCredits {
  const s = db();
  const month = sentBetween(`${COMM_MONTH}-01T00:00:00`);
  const used = month.reduce((a, m) => a + m.credits, 0);
  const days = Math.max(1, workingDays(`${COMM_MONTH}-01`, commToday(), s.holidays).length);
  const dailyAverage = Math.round(used / days);
  const balance = smsBalance();
  return { balance, usedThisMonth: used, dailyAverage, runwayDays: dailyAverage ? Math.floor(balance / dailyAverage) : 999, pricePaisa: platformSetting("sms.costPerSms", DEFAULT_SMS_PAISA), spentThisMonthPaisa: smsSpentThisMonthPaisa() };
}

function overview(): CommOverview {
  const d = monthDeliveries();
  const total = d.length || 1;
  const split = (["app", "sms", "email"] as Channel[]).map((channel) => ({ channel, pct: Math.round((d.filter((r) => r.channel === channel).length / total) * 100) }));
  const delivered = d.filter((r) => r.state !== "failed" && r.state !== "sent" && r.state !== "queued").length;
  const read = d.filter((r) => r.state === "read" || r.state === "acted").length;
  const readRate = pct(read, delivered);
  const deliveryRate = pct(delivered, d.length, 1);
  return {
    messages: { value: d.length, deltaPct: pct(d.length - PRIOR_MONTH.messages, PRIOR_MONTH.messages), split },
    readRate: { value: readRate, delta: readRate - PRIOR_MONTH.readRate },
    credits: credits(),
    deliveryRate: { value: deliveryRate, delta: Math.round((deliveryRate - PRIOR_MONTH.deliveryRate) * 10) / 10 },
    failed: d.filter((r) => r.state === "failed").length,
  };
}

/** Sent → Delivered → Read → Acted over the last 7 or 30 days. */
function funnel(days: 7 | 30): FunnelStep[] {
  const from = `${addDays(commToday(), -(days - 1))}T00:00:00`;
  return funnelOf(deliveriesBetween(from));
}

export interface AutomationTodayItem {
  id: string;
  icon: "absence" | "fee" | "fallback" | "birthday" | "event" | "other";
  text: string;
  count: number;
  automationId: string | null;
}

function automationToday(): AutomationTodayItem[] {
  const s = db();
  const from = `${commToday()}T00:00:00`;
  const today = sentBetween(from);
  const people = (id: string) => today.filter((m) => m.automationId === id).reduce((a, m) => a + peopleCounts(m).recipients, 0);
  const fallbacks = today.concat(sentBetween(`${addDays(commToday(), -1)}T00:00:00`, from)).flatMap((m) => liveRecipients(m).filter((r) => r.fallback && (r.history[0]?.at ?? "") >= from)).length;
  const scheduledToday = s.messages.filter((m) => m.status === "scheduled" && m.scheduledAt?.startsWith(commToday()) && m.automationId);
  const out: AutomationTodayItem[] = [
    { id: "absence", icon: "absence", text: "absence alerts sent", count: people("auto-absent"), automationId: "auto-absent" },
    { id: "fee", icon: "fee", text: "fee reminders sent", count: people("auto-fee"), automationId: "auto-fee" },
    { id: "fallback", icon: "fallback", text: "unread app messages got an SMS fallback", count: fallbacks, automationId: "auto-fallback" },
    { id: "birthday", icon: "birthday", text: "birthday wishes", count: people("auto-birthday") + scheduledToday.filter((m) => m.automationId === "auto-birthday").reduce((a, m) => a + m.recipientCount, 0), automationId: "auto-birthday" },
  ];
  return out;
}

/* ── Best time ────────────────────────────────────────────────────────── */

let priorSamples: SendSample[] | null = null;
tenantState("messaging-samples", { init: () => null as SendSample[] | null, save: () => priorSamples, load: (s) => (priorSamples = s) });
/** Eight weeks of earlier sends (before per-message records) shape the heatmap; recent reads add to it. */
function samples(): SendSample[] {
  if (!priorSamples) {
    const rand = rngFor("comm-best-time");
    const bandRate = [0.56, 0.71, 0.6, 0.72, 0.89, 0.76];
    const dayRate = [1, 1, 1, 0.98, 0.95, 0.82, 0.9]; // Mon … Sun
    const out: SendSample[] = [];
    for (let i = 0; i < 4200; i++) {
      const day = Math.floor(rand() * 7);
      const band = Math.floor(rand() * TIME_BANDS.length);
      // Monday 2025-09-22 + weeks.
      const date = addDays("2025-09-22", Math.floor(rand() * 8) * 7 + day);
      const at = addMinutes(stampAt(date, "00:00"), TIME_BANDS[band].from + Math.floor(rand() * 110));
      out.push({ at, read: rand() < bandRate[band] * dayRate[day] });
    }
    priorSamples = out;
  }
  const recent = sentBetween(`${addDays(commToday(), -30)}T00:00:00`).flatMap((m) =>
    liveRecipients(m).filter((r) => r.channel !== "email").map((r) => ({ at: r.history[0].at, read: r.state === "read" || r.state === "acted" })),
  );
  return [...priorSamples, ...recent];
}

const bestTime = (): BestTimeHeatmap => bestTimeHeatmap(samples());

/* ── Public API ───────────────────────────────────────────────────────── */

export const messagingService = scopedService({
  send: (input: SendInput) => req(() => ({ id: send(input).id }), { id: "" }),
  compose: (input: ComposeInput) => req(() => compose(input), { messageId: "", noticeId: null, status: "draft" as const, held: false }),
  emergency: (input: { rules: AudienceRule[]; title: string; message: string; channels: Channel[] }) => req(() => emergencyAlert(input), { messageId: "", recipients: 0 }),
  cancel: (id: string) => req(() => cancel(id), undefined),
  duplicate: (id: string) => req(() => duplicate(id), ""),
  retryFailed: (ids?: string[]) => req(() => retryFailed(ids), { messageId: "", recipients: 0 }),
  getMessage: (id: string) => req(() => {
    releaseDue();
    const m = db().messages.find((x) => x.id === id);
    return m ? messageNow(m) : null;
  }, null),
  getOverview: () => req(overview, null),
  getFunnel: (days: 7 | 30) => req(() => funnel(days), []),
  getCampaigns: (q: CampaignQuery = {}) => req(() => campaigns(q), []),
  getReport: (id: string) => req(() => report(id), null),
  getLogs: (q: LogQuery = {}) => req(() => logs(q), []),
  getCredits: () => req(credits, null),
  buyCredits: (amount: number) =>
    req(() => {
      if (amount <= 0) throw new ServiceError("Choose a pack.");
      // Placeholder: no payment is taken; the balance is topped up for the demo.
      db().creditsBought += amount;
      touch();
      return smsBalance();
    }, 0),
  getBestTime: () => req(bestTime, null),
  getAutomationToday: () => req(automationToday, []),
  /** Recipients of one message (Fix contacts, report drill-down). */
  getRecipients: (id: string) => req(() => {
    const m = db().messages.find((x) => x.id === id);
    return m ? liveRecipients(m) : [];
  }, []),
});

export { FAILURE_LABEL, recipientsOf };
