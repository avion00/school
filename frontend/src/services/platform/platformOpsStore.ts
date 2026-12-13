/**
 * Platform Settings lists (Part B): system email and SMS templates, sender ID
 * requests, the platform outbox (test sends), feature flags and the beta
 * program, backups, privacy requests, announcements and release notes, API
 * keys and webhooks, legal documents and who accepted them, and the danger
 * zone's emergency state. Not part of any school's partition. Saved to
 * `sms:platform:platform-ops`. Light imports only: school-side hooks read it.
 */
import type { Announcement, LegalAcceptance, LegalDocId, LegalVersion, PlatformFlag } from "@/lib/settings/platform/ops";
import { EVEREST_ID, HIMALAYAN_ID, SUNRISE_ID } from "@/lib/tenancy/ids";
import { platformKey, readJson, removeKey, writeJson } from "@/lib/tenancy/storage";

export type TemplateChannel = "email" | "sms";

export interface SystemTemplate {
  id: string;
  channel: TemplateChannel;
  name: string;
  /** Emails only. */
  subject: { en: string; ne: string };
  body: { en: string; ne: string };
  variables: string[];
  updatedAt: string;
  updatedBy: string;
}

export type RequestStatus = "pending" | "approved" | "rejected";

export interface SenderIdRequest {
  id: string;
  schoolId: string;
  senderId: string;
  reason: string;
  status: RequestStatus;
  requestedAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
}

export interface OutboxEntry {
  id: string;
  channel: "email" | "sms" | "push" | "webhook";
  to: string;
  subject: string;
  at: string;
  status: "sent" | "delivered" | "failed";
  by: string;
}

export interface BackupRun {
  schoolId: string;
  at: string;
  sizeBytes: number;
  status: "ok" | "failed" | "running";
}

export interface PrivacyRequest {
  id: string;
  kind: "export" | "deletion";
  /** A whole school, or one person in it. */
  subject: "school" | "person";
  schoolId: string;
  person: string | null;
  requestedAt: string;
  dueAt: string;
  status: "open" | "approved" | "rejected" | "done";
  note: string;
}

export interface ReleaseNote {
  id: string;
  version: string;
  title: string;
  detail: string;
  date: string;
  published: boolean;
}

export interface ApiKey {
  id: string;
  name: string;
  /** The first characters, shown in lists; the full key is shown once. */
  prefix: string;
  scopes: string[];
  createdAt: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  status: "active" | "revoked";
  createdBy: string;
}

export interface Webhook {
  id: string;
  url: string;
  events: string[];
  secretSet: boolean;
  status: "active" | "paused";
  createdAt: string;
}

export interface WebhookDelivery {
  id: string;
  webhookId: string;
  event: string;
  at: string;
  status: number;
  ms: number;
}

export interface LegalDocState {
  draft: string;
  versions: LegalVersion[];
}

export interface PlatformOpsState {
  version: 1;
  templates: SystemTemplate[];
  senderIds: SenderIdRequest[];
  outbox: OutboxEntry[];
  flags: PlatformFlag[];
  beta: string[];
  backups: BackupRun[];
  privacy: PrivacyRequest[];
  announcements: Announcement[];
  /** User id → announcement ids they closed. */
  dismissed: Record<string, string[]>;
  releases: ReleaseNote[];
  apiKeys: ApiKey[];
  webhooks: Webhook[];
  deliveries: WebhookDelivery[];
  legal: Record<LegalDocId, LegalDocState>;
  acceptances: LegalAcceptance[];
  /** Emergency read-only mode for every school. */
  paused: { at: string; by: string } | null;
  /** Everyone signed in before this time is signed out. */
  signOutBefore: string | null;
  seq: number;
}

const KEY = platformKey("platform-ops");
const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const ahead = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const OWNER = "Platform Owner";

const email = (id: string, name: string, subject: string, subjectNe: string, body: string, bodyNe: string, variables: string[]): SystemTemplate => ({ id, channel: "email", name, subject: { en: subject, ne: subjectNe }, body: { en: body, ne: bodyNe }, variables, updatedAt: ago(24 * 30), updatedBy: OWNER });
const sms = (id: string, name: string, body: string, bodyNe: string, variables: string[]): SystemTemplate => ({ id, channel: "sms", name, subject: { en: "", ne: "" }, body: { en: body, ne: bodyNe }, variables, updatedAt: ago(24 * 30), updatedBy: OWNER });

const flag = (key: string, name: string, description: string, extra: Partial<PlatformFlag>): PlatformFlag => ({
  key,
  name,
  description,
  type: "release",
  status: "off",
  plans: [],
  schools: [],
  percent: 0,
  includeBeta: true,
  startsAt: null,
  endsAt: null,
  notes: "",
  owner: OWNER,
  createdAt: ago(24 * 20),
  changedAt: ago(24 * 3),
  archived: false,
  ...extra,
});

const LEGAL_BODY: Record<LegalDocId, string> = {
  terms: "These terms cover your school's use of SchoolOS.\n\n1. Your account. The school is responsible for who it invites and what they do.\n2. Your data. The school owns the records it enters. We use them only to run the service.\n3. Payment. Plans are billed yearly or monthly as chosen.\n4. Ending. Either side may end the service with 30 days' notice; the school can export its data first.",
  privacy: "This policy explains what we store and why.\n\nWe store the records your school enters (students, parents, staff, attendance, exams, fees and messages). We use them only to run your school's account. We never sell data. Contact details are never sent to AI services.",
  dpa: "This agreement covers how SchoolOS processes personal data on the school's behalf. The school is the controller; SchoolOS is the processor and follows the school's instructions.",
  "acceptable-use": "Use SchoolOS only for running your school. Don't send spam, upload unlawful content, or try to reach another school's data.",
  cookies: "We use only the cookies needed to keep you signed in and remember your choices. No advertising cookies.",
};

function seed(): PlatformOpsState {
  const v1 = (doc: LegalDocId, requireAcceptance: boolean): LegalDocState => ({ draft: LEGAL_BODY[doc], versions: [{ version: 1, publishedAt: ago(24 * 120), summary: "First version.", body: LEGAL_BODY[doc], requireAcceptance, publishedBy: OWNER }] });
  return {
    version: 1,
    templates: [
      email("invitation", "Invitation", "You're invited to {{school}} on {{product}}", "{{product}} मा {{school}} को निमन्त्रणा", "Hello {{name}},\n\n{{school}} has invited you to {{product}}. Your username is {{username}}.\n\nSign in: {{link}}", "नमस्ते {{name}},\n\n{{school}} ले तपाईंलाई {{product}} मा निम्त्याएको छ। तपाईंको युजरनेम {{username}} हो।\n\nसाइन इन: {{link}}", ["name", "school", "product", "username", "link"]),
      email("password-reset", "Password reset", "Reset your {{product}} password", "{{product}} पासवर्ड रिसेट", "Hello {{name}},\n\nUse this link to choose a new password. It works for {{minutes}} minutes.\n\n{{link}}", "नमस्ते {{name}},\n\nनयाँ पासवर्ड रोज्न यो लिंक प्रयोग गर्नुहोस्। यो {{minutes}} मिनेटसम्म चल्छ।\n\n{{link}}", ["name", "product", "minutes", "link"]),
      email("otp", "Sign-in code", "Your {{product}} code: {{code}}", "तपाईंको {{product}} कोड: {{code}}", "Your code is {{code}}. It expires in {{minutes}} minutes. Never share it.", "तपाईंको कोड {{code}} हो। यो {{minutes}} मिनेटमा सकिन्छ। कसैलाई नदिनुहोस्।", ["product", "code", "minutes"]),
      email("invoice", "Billing invoice", "Invoice {{number}} from {{company}}", "{{company}} बाट बिल {{number}}", "Hello {{school}},\n\nYour invoice {{number}} for {{amount}} is ready. Due by {{due}}.\n\n{{link}}", "नमस्ते {{school}},\n\n{{amount}} को बिल {{number}} तयार छ। {{due}} भित्र तिर्नुहोस्।\n\n{{link}}", ["school", "company", "number", "amount", "due", "link"]),
      email("receipt", "Payment receipt", "Payment received — thank you", "भुक्तानी प्राप्त भयो — धन्यवाद", "We received {{amount}} on {{date}} for invoice {{number}}.", "बिल {{number}} का लागि {{date}} मा {{amount}} प्राप्त भयो।", ["amount", "date", "number"]),
      email("trial-ending", "Trial ending", "Your trial ends in {{days}} days", "तपाईंको परीक्षण {{days}} दिनमा सकिन्छ", "Hello {{school}},\n\nYour {{plan}} trial ends on {{date}}. Choose a plan to keep everything running.", "नमस्ते {{school}},\n\nतपाईंको {{plan}} परीक्षण {{date}} मा सकिन्छ। सबै चलिरहन योजना रोज्नुहोस्।", ["school", "plan", "date", "days"]),
      email("suspension", "Suspension notice", "Your {{product}} account is suspended", "तपाईंको {{product}} खाता निलम्बित छ", "Hello {{school}},\n\nYour account was suspended on {{date}}: {{reason}}. Your data is safe. Contact us to restore access.", "नमस्ते {{school}},\n\n{{date}} मा तपाईंको खाता निलम्बित भयो: {{reason}}। तपाईंको डाटा सुरक्षित छ।", ["school", "product", "date", "reason"]),
      email("support-session", "Support session", "{{agent}} opened a support session", "{{agent}} ले सहयोग सत्र खोल्नुभयो", "{{agent}} from {{product}} support opened your school ({{mode}}) at {{time}}. Reason: {{reason}}.", "{{product}} सहयोगबाट {{agent}} ले {{time}} मा तपाईंको विद्यालय खोल्नुभयो ({{mode}})। कारण: {{reason}}।", ["agent", "product", "mode", "time", "reason"]),
      sms("sms-otp", "Sign-in code", "{{code}} is your {{product}} code. Valid {{minutes}} min. Don't share it.", "{{code}} तपाईंको {{product}} कोड हो। {{minutes}} मिनेट मान्य। नदिनुहोस्।", ["code", "product", "minutes"]),
      sms("sms-credentials", "Login details", "{{school}}: your username is {{username}}, password {{password}}. Sign in at {{link}}", "{{school}}: युजरनेम {{username}}, पासवर्ड {{password}}। {{link}} मा साइन इन गर्नुहोस्।", ["school", "username", "password", "link"]),
      sms("sms-reminder", "Reminder", "{{school}}: reminder — {{text}}", "{{school}}: सम्झना — {{text}}", ["school", "text"]),
    ],
    senderIds: [
      { id: "sid-1", schoolId: SUNRISE_ID, senderId: "SUNRISE", reason: "Our school name, as parents know it.", status: "approved", requestedAt: ago(24 * 60), decidedAt: ago(24 * 58), decidedBy: OWNER },
      { id: "sid-2", schoolId: HIMALAYAN_ID, senderId: "HIMALAYAN", reason: "Parents ignore unknown senders.", status: "pending", requestedAt: ago(20), decidedAt: null, decidedBy: null },
      { id: "sid-3", schoolId: EVEREST_ID, senderId: "EVEREST_ES", reason: "Short form of Everest English School.", status: "pending", requestedAt: ago(4), decidedAt: null, decidedBy: null },
    ],
    outbox: [
      { id: "ob-1", channel: "email", to: "owner@platform.test", subject: "Test email from SchoolOS", at: ago(24 * 2), status: "delivered", by: OWNER },
    ],
    flags: [
      flag("new-report-builder", "New report builder", "The redesigned report builder in Reports & Analytics.", { status: "plans", plans: ["plan-premium", "plan-enterprise"], changedAt: ago(30) }),
      flag("parent-app-meetings", "Parent app: meetings", "Parents book and join parent–teacher meetings from their app.", { status: "percent", percent: 30, type: "experiment" }),
      flag("face-attendance", "Face attendance", "Mark staff attendance with a face check at the gate device.", { status: "schools", schools: [SUNRISE_ID], notes: "Pilot with Sunrise until the end of the term." }),
      flag("sms-gateway-off", "SMS sending (kill switch)", "Turn on to stop all SMS sending at once if a gateway misbehaves.", { type: "kill-switch", includeBeta: false }),
    ],
    beta: [HIMALAYAN_ID],
    backups: [],
    privacy: [
      { id: "pr-1", kind: "export", subject: "person", schoolId: SUNRISE_ID, person: "Sita Gurung (parent)", requestedAt: ago(48), dueAt: ahead(24 * 28), status: "open", note: "Wants a copy of her child's records." },
      { id: "pr-2", kind: "deletion", subject: "person", schoolId: HIMALAYAN_ID, person: "Ramesh Thapa (former staff)", requestedAt: ago(24 * 6), dueAt: ahead(24 * 24), status: "open", note: "Left the school last year." },
      { id: "pr-3", kind: "export", subject: "school", schoolId: EVEREST_ID, person: null, requestedAt: ago(24 * 15), dueAt: ago(24 * 1), status: "done", note: "Full export before switching plans." },
    ],
    announcements: [
      { id: "an-1", title: "SMS rates fall from Poush 1", message: "SMS now costs less on every plan. Nothing to do: new sends use the new rate.", type: "info", audience: "all", plans: [], schoolIds: [], roles: [], startsAt: ago(24), endsAt: ahead(24 * 6), dismissible: true, link: "", views: 38, createdAt: ago(26), createdBy: OWNER },
      { id: "an-2", title: "Planned maintenance on Saturday night", message: "SchoolOS will be closed from 1 AM to 3 AM for an update.", type: "warning", audience: "all", plans: [], schoolIds: [], roles: ["school-admin", "principal"], startsAt: ahead(24 * 3), endsAt: ahead(24 * 5), dismissible: false, link: "", views: 0, createdAt: ago(2), createdBy: OWNER },
    ],
    dismissed: {},
    releases: [{ id: "rel-1", version: "1.2.0", title: "Platform settings", detail: "Clearer sign-in pages, stricter security rules from the platform, and AI features you can control.", date: new Date().toISOString().slice(0, 10), published: false }],
    apiKeys: [{ id: "key-1", name: "Mobile app (staging)", prefix: "sk_live_7Hd2", scopes: ["schools:read", "students:read"], createdAt: ago(24 * 45), expiresAt: ahead(24 * 320), lastUsedAt: ago(3), status: "active", createdBy: OWNER }],
    webhooks: [{ id: "wh-1", url: "https://hooks.example.com/schoolos", events: ["school.created", "invoice.paid"], secretSet: true, status: "active", createdAt: ago(24 * 30) }],
    deliveries: [
      { id: "whd-2", webhookId: "wh-1", event: "invoice.paid", at: ago(5), status: 200, ms: 182 },
      { id: "whd-1", webhookId: "wh-1", event: "school.created", at: ago(24 * 3), status: 500, ms: 2011 },
    ],
    legal: { terms: v1("terms", true), privacy: v1("privacy", true), dpa: v1("dpa", false), "acceptable-use": v1("acceptable-use", false), cookies: v1("cookies", false) },
    acceptances: [],
    paused: null,
    signOutBefore: null,
    seq: 100,
  };
}

function load(): PlatformOpsState {
  const saved = readJson<PlatformOpsState | null>(KEY, null);
  if (!saved || saved.version !== 1) return seed();
  return { ...seed(), ...saved };
}

let state = load();
let version = 0;
const listeners = new Set<() => void>();

export const opsState = () => state;
export const opsVersion = () => version;

export function subscribeOps(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function updateOps(change: (current: PlatformOpsState) => Partial<PlatformOpsState>) {
  state = { ...state, ...change(state) };
  version++;
  writeJson(KEY, state);
  listeners.forEach((l) => l());
}

export function nextOpsId(prefix: string): string {
  const n = state.seq;
  state = { ...state, seq: n + 1 };
  return `${prefix}-${Date.now().toString(36)}${n}`;
}

/** Tests and "Reset demo data". */
export function resetOpsStore() {
  removeKey(KEY);
  state = seed();
  version++;
  listeners.forEach((l) => l());
}

// Other tabs (a school admin in one, the console in another) see changes at once.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    state = load();
    version++;
    listeners.forEach((l) => l());
  });
}
