/**
 * Platform Settings Part B actions: templates and test sends, sender ID
 * requests, feature flags and the beta program, backups, privacy requests,
 * announcements and release notes, API keys and webhooks, legal documents,
 * and the danger zone. Each write checks the actor and goes to the platform
 * audit log. Keys and secrets here are placeholders: real ones live on the
 * server, which will replace these bodies.
 */
import { formatDateTime } from "@/lib/format";
import { latestVersion, LEGAL_DOCS, type Announcement, type LegalDocId, type PlatformFlag } from "@/lib/settings/platform/ops";
import { withTenant } from "@/lib/tenancy/context";
import { getSession } from "@/services/accessSession";
import { snapshot } from "@/services/backupService";
import { emitNotification } from "@/services/notify";
import { ServiceError } from "@/services/source";
import { commitSettings, schoolSetting } from "@/services/settingsStore";
import { asSystem } from "@/services/platform/accessPolicy";
import { platformNow } from "@/services/platform/enforcedRules";
import { nextOpsId, opsState, updateOps, type ApiKey, type BackupRun, type PrivacyRequest, type ReleaseNote, type SystemTemplate, type Webhook } from "@/services/platform/platformOpsStore";
import { actor, audit, editor, liveSchools, schoolAdmins, type Actor } from "@/services/platform/platformSettingsService";
import { resetTranslations } from "@/services/platform/platformSettingsStore";
import { findSchool, notifyPlatform, platformState, updatePlatform } from "@/services/platform/platformStore";
import type { SchoolId } from "@/types/tenancy";

const now = () => new Date().toISOString();
const schoolName = (id: string) => findSchool(id)?.name ?? id;

/* ── Templates and test sends ─────────────────────────────────────────── */

export function saveTemplate(id: string, patch: Pick<SystemTemplate, "subject" | "body">) {
  const t = opsState().templates.find((x) => x.id === id);
  if (!t) throw new ServiceError("That template no longer exists.");
  if (!patch.body.en.trim()) throw new ServiceError("Write the English text.");
  if (t.channel === "email" && !patch.subject.en.trim()) throw new ServiceError("Add a subject.");
  const who = editor(t.channel);
  updateOps((s) => ({ templates: s.templates.map((x) => (x.id === id ? { ...x, ...patch, updatedAt: now(), updatedBy: who.name } : x)) }));
  audit(who, "template-edited", `${t.channel === "email" ? "Email" : "SMS"} template: ${t.name}`, [id]);
}

/** A test message, logged to the platform outbox. Nothing is really sent in mock mode. */
export function sendTest(channel: "email" | "sms" | "push", to: string) {
  const who = editor(channel);
  const target = to.trim();
  if (!target) throw new ServiceError(channel === "email" ? "Enter an email address." : channel === "sms" ? "Enter a mobile number." : "Enter a device name.");
  if (channel === "email" && !/^\S+@\S+\.\S+$/.test(target)) throw new ServiceError("Enter an email like you@school.edu.np.");
  if (channel === "sms" && !/^9[78]\d{8}$/.test(target.replace(/\D/g, ""))) throw new ServiceError("Enter a 10-digit mobile number starting with 97 or 98.");
  const subject = channel === "email" ? "Test email from the platform" : channel === "sms" ? "Test SMS from the platform" : "Test notification";
  updateOps((s) => ({ outbox: [{ id: nextOpsId("ob"), channel, to: target, subject, at: now(), status: "sent" as const, by: who.name }, ...s.outbox].slice(0, 50) }));
  audit(who, "test-sent", `${subject} → ${target}`);
}

/* ── Sender IDs ───────────────────────────────────────────────────────── */

/** A school asks for its own sender ID (from its Messaging settings). */
export function requestSenderId(schoolId: SchoolId, senderId: string, reason: string) {
  const id = senderId.trim().toUpperCase();
  if (!/^[A-Z0-9_]{3,11}$/.test(id)) throw new ServiceError("Use 3–11 letters or digits, without spaces.");
  if (opsState().senderIds.some((r) => r.schoolId === schoolId && r.senderId === id && r.status === "pending")) throw new ServiceError("That request is already waiting.");
  updateOps((s) => ({ senderIds: [{ id: nextOpsId("sid"), schoolId, senderId: id, reason: reason.trim(), status: "pending" as const, requestedAt: now(), decidedAt: null, decidedBy: null }, ...s.senderIds] }));
  notifyPlatform({ at: now(), type: "settings", title: "Sender ID requested", detail: `${schoolName(schoolId)} asks for “${id}”.`, schoolId });
}

/** Approve: the school's SMS go out with it from now on. Reject: it keeps its current one. */
export function decideSenderId(requestId: string, approve: boolean) {
  const who = editor("sms");
  const r = opsState().senderIds.find((x) => x.id === requestId);
  if (!r || r.status !== "pending") throw new ServiceError("That request was already decided.");
  updateOps((s) => ({ senderIds: s.senderIds.map((x) => (x.id === requestId ? { ...x, status: approve ? ("approved" as const) : ("rejected" as const), decidedAt: now(), decidedBy: who.name } : x)) }));
  if (approve) {
    asSystem(() =>
      withTenant(r.schoolId, () => {
        commitSettings([{ key: "messaging.smsSenderId", level: "school", target: null, before: schoolSetting("messaging.smsSenderId"), after: r.senderId }], { auto: true });
        emitNotification("platform-setting-changed", { id: `sid:${r.id}`, auto: "Platform", to: { userIds: schoolAdmins() }, data: { product: "Platform", setting: "SMS sender ID", detail: `“${r.senderId}” is approved. Your SMS now come from it.`, when: formatDateTime(now()) } });
      }),
    );
  }
  audit(who, approve ? "sender-id-approved" : "sender-id-rejected", `${schoolName(r.schoolId)}: ${r.senderId}`, [r.schoolId, r.id]);
}

/* ── Feature flags ────────────────────────────────────────────────────── */

export function saveFlag(input: PlatformFlag, isNew = false) {
  const who = editor("flags");
  if (!/^[a-z0-9-]{3,40}$/.test(input.key)) throw new ServiceError("Use a key like new-report-builder (small letters, numbers, dashes).");
  if (!input.name.trim()) throw new ServiceError("Give the flag a name.");
  if (input.status === "plans" && !input.plans.length) throw new ServiceError("Choose at least one plan.");
  if (input.status === "schools" && !input.schools.length) throw new ServiceError("Choose at least one school.");
  if (input.startsAt && input.endsAt && input.endsAt <= input.startsAt) throw new ServiceError("The end must be after the start.");
  const exists = opsState().flags.some((f) => f.key === input.key);
  if (isNew && exists) throw new ServiceError("A flag with that key already exists.");
  const flag = { ...input, percent: Math.max(0, Math.min(100, Math.round(input.percent))), changedAt: now(), ...(isNew ? { createdAt: now(), owner: who.name } : {}) };
  updateOps((s) => ({ flags: exists ? s.flags.map((f) => (f.key === flag.key ? flag : f)) : [flag, ...s.flags] }));
  audit(who, isNew ? "flag-created" : "flag-changed", `Feature flag ${flag.key}: ${flag.status}${flag.status === "percent" ? ` ${flag.percent}%` : ""}`, [flag.key]);
}

export function archiveFlag(key: string, archived = true) {
  const who = editor("flags");
  updateOps((s) => ({ flags: s.flags.map((f) => (f.key === key ? { ...f, archived, changedAt: now() } : f)) }));
  audit(who, archived ? "flag-archived" : "flag-restored", `Feature flag ${key}`, [key]);
}

export function setBeta(schoolId: SchoolId, on: boolean) {
  const who = editor("flags");
  updateOps((s) => ({ beta: on ? [...new Set([...s.beta, schoolId])] : s.beta.filter((x) => x !== schoolId) }));
  audit(who, on ? "beta-joined" : "beta-left", `${schoolName(schoolId)} ${on ? "joined" : "left"} the beta program`, [schoolId]);
}

/* ── Backups ──────────────────────────────────────────────────────────── */

/** The last run for each school (seeded the first time: yesterday's runs, one failed). */
export function backupRuns(): BackupRun[] {
  const saved = opsState().backups;
  const schools = liveSchools();
  return schools.map((school, i) => saved.find((b) => b.schoolId === school.id) ?? { schoolId: school.id, at: new Date(Date.now() - (20 + i) * 3_600_000).toISOString(), sizeBytes: 1_800_000 + i * 640_000, status: school.status === "suspended" ? ("failed" as const) : ("ok" as const) });
}

/** Back up every school now: the same JSON copy a school downloads from Settings → Data & Backup. */
export function backUpAllNow(): BackupRun[] {
  const who = actor("platform.settings.edit");
  const runs: BackupRun[] = liveSchools().map((school) => {
    try {
      const size = asSystem(() => withTenant(school.id, () => JSON.stringify(snapshot()).length));
      return { schoolId: school.id, at: now(), sizeBytes: size, status: "ok" as const };
    } catch {
      return { schoolId: school.id, at: now(), sizeBytes: 0, status: "failed" as const };
    }
  });
  updateOps(() => ({ backups: runs }));
  const failed = runs.filter((r) => r.status === "failed");
  if (failed.length) notifyPlatform({ at: now(), type: "settings", title: `Backup failed for ${failed.length} ${failed.length === 1 ? "school" : "schools"}`, detail: failed.map((r) => schoolName(r.schoolId)).join(", ") });
  audit(who, "backup-all", `Backed up ${runs.length - failed.length} of ${runs.length} schools`);
  return runs;
}

/* ── Privacy requests ─────────────────────────────────────────────────── */

export function decidePrivacy(id: string, status: Exclude<PrivacyRequest["status"], "open">) {
  const who = editor("data");
  const r = opsState().privacy.find((x) => x.id === id);
  if (!r) throw new ServiceError("That request no longer exists.");
  updateOps((s) => ({ privacy: s.privacy.map((x) => (x.id === id ? { ...x, status } : x)) }));
  audit(who, `privacy-${status}`, `${r.kind === "export" ? "Data export" : "Deletion"} for ${r.person ?? schoolName(r.schoolId)}`, [r.schoolId, id]);
}

/* ── Announcements and release notes ──────────────────────────────────── */

export function saveAnnouncement(input: Omit<Announcement, "id" | "views" | "createdAt" | "createdBy"> & { id?: string }) {
  const who = editor("maintenance");
  if (!input.title.trim()) throw new ServiceError("Add a title.");
  if (!input.message.trim()) throw new ServiceError("Write the message.");
  if (input.audience === "plans" && !input.plans.length) throw new ServiceError("Choose at least one plan.");
  if (input.audience === "schools" && !input.schoolIds.length) throw new ServiceError("Choose at least one school.");
  if (input.endsAt && input.endsAt <= input.startsAt) throw new ServiceError("The end must be after the start.");
  const existing = input.id ? opsState().announcements.find((a) => a.id === input.id) : null;
  const next: Announcement = existing ? { ...existing, ...input, id: existing.id } : { ...input, id: nextOpsId("an"), views: 0, createdAt: now(), createdBy: who.name };
  updateOps((s) => ({ announcements: existing ? s.announcements.map((a) => (a.id === next.id ? next : a)) : [next, ...s.announcements] }));
  audit(who, existing ? "announcement-changed" : "announcement-created", next.title, [next.id]);
  return next;
}

export function endAnnouncement(id: string) {
  const who = editor("maintenance");
  updateOps((s) => ({ announcements: s.announcements.map((a) => (a.id === id ? { ...a, endsAt: platformNow() } : a)) }));
  audit(who, "announcement-ended", opsState().announcements.find((a) => a.id === id)?.title ?? id, [id]);
}

/** A school user closes a banner (or sees it for the first time: counted once). */
export function dismissAnnouncement(userId: string, id: string) {
  updateOps((s) => ({ dismissed: { ...s.dismissed, [userId]: [...new Set([...(s.dismissed[userId] ?? []), id])] } }));
}

const viewed = new Set<string>();
export function countAnnouncementView(userId: string, id: string) {
  const k = `${userId}:${id}`;
  if (viewed.has(k)) return;
  viewed.add(k);
  queueMicrotask(() => updateOps((s) => ({ announcements: s.announcements.map((a) => (a.id === id ? { ...a, views: a.views + 1 } : a)) })));
}

export function saveRelease(input: Omit<ReleaseNote, "id"> & { id?: string }) {
  const who = editor("maintenance");
  if (!/^\d+\.\d+\.\d+$/.test(input.version)) throw new ServiceError("Use a version like 1.2.0.");
  if (!input.title.trim() || !input.detail.trim()) throw new ServiceError("Add a title and what changed.");
  const existing = input.id ? opsState().releases.find((r) => r.id === input.id) : null;
  const next: ReleaseNote = { ...input, id: existing?.id ?? nextOpsId("rel") };
  updateOps((s) => ({ releases: existing ? s.releases.map((r) => (r.id === next.id ? next : r)) : [next, ...s.releases] }));
  audit(who, next.published ? "release-published" : "release-saved", `What's new ${next.version}: ${next.title}`, [next.id]);
  return next;
}

/* ── API keys and webhooks ────────────────────────────────────────────── */

const randomKey = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 56]).join("");

export const API_SCOPES = ["schools:read", "schools:write", "students:read", "attendance:read", "invoices:read", "webhooks:manage"] as const;
export const WEBHOOK_EVENTS = ["school.created", "school.suspended", "invoice.paid", "student.admitted", "attendance.marked", "payment.failed"] as const;

/** Creates a key and returns the full key once; only its prefix is kept. */
export function createApiKey(input: { name: string; scopes: string[]; expiresInDays: number | null }): { key: ApiKey; secret: string } {
  const who = editor("integrations");
  if (!input.name.trim()) throw new ServiceError("Name the key (what uses it).");
  if (!input.scopes.length) throw new ServiceError("Choose at least one scope.");
  const secret = `sk_live_${randomKey(32)}`;
  const key: ApiKey = { id: nextOpsId("key"), name: input.name.trim(), prefix: secret.slice(0, 12), scopes: input.scopes, createdAt: now(), expiresAt: input.expiresInDays ? new Date(Date.now() + input.expiresInDays * 86_400_000).toISOString() : null, lastUsedAt: null, status: "active", createdBy: who.name };
  updateOps((s) => ({ apiKeys: [key, ...s.apiKeys] }));
  audit(who, "api-key-created", `API key “${key.name}” (${key.scopes.join(", ")})`, [key.id]);
  return { key, secret };
}

/** Sensitive: the UI asks for the 2-step code first. */
export function revokeApiKey(id: string) {
  const who = editor("integrations");
  const key = opsState().apiKeys.find((k) => k.id === id);
  if (!key || key.status === "revoked") throw new ServiceError("That key is already revoked.");
  updateOps((s) => ({ apiKeys: s.apiKeys.map((k) => (k.id === id ? { ...k, status: "revoked" as const } : k)) }));
  audit(who, "api-key-revoked", `API key “${key.name}” (${key.prefix}…)`, [id]);
}

export function saveWebhook(input: { id?: string; url: string; events: string[]; status: Webhook["status"]; secretSet: boolean }) {
  const who = editor("integrations");
  if (!/^https:\/\/[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(input.url.trim())) throw new ServiceError("Use an https:// address.");
  if (!input.events.length) throw new ServiceError("Choose at least one event.");
  const existing = input.id ? opsState().webhooks.find((w) => w.id === input.id) : null;
  const next: Webhook = { id: existing?.id ?? nextOpsId("wh"), url: input.url.trim(), events: input.events, status: input.status, secretSet: input.secretSet, createdAt: existing?.createdAt ?? now() };
  updateOps((s) => ({ webhooks: existing ? s.webhooks.map((w) => (w.id === next.id ? next : w)) : [next, ...s.webhooks] }));
  audit(who, existing ? "webhook-changed" : "webhook-created", next.url, [next.id]);
  return next;
}

export function removeWebhook(id: string) {
  const who = editor("integrations");
  const hook = opsState().webhooks.find((w) => w.id === id);
  updateOps((s) => ({ webhooks: s.webhooks.filter((w) => w.id !== id), deliveries: s.deliveries.filter((d) => d.webhookId !== id) }));
  audit(who, "webhook-removed", hook?.url ?? id, [id]);
}

/** A test event, logged as a delivery (addresses containing "fail" answer 500). */
export function testWebhook(id: string) {
  const who = editor("integrations");
  const hook = opsState().webhooks.find((w) => w.id === id);
  if (!hook) throw new ServiceError("That webhook no longer exists.");
  const failed = hook.url.includes("fail");
  const delivery = { id: nextOpsId("whd"), webhookId: id, event: "test.ping", at: now(), status: failed ? 500 : 200, ms: failed ? 2000 : 120 + Math.round(Math.random() * 200) };
  updateOps((s) => ({ deliveries: [delivery, ...s.deliveries].slice(0, 100), outbox: [{ id: nextOpsId("ob"), channel: "webhook" as const, to: hook.url, subject: "test.ping", at: now(), status: failed ? ("failed" as const) : ("delivered" as const), by: who.name }, ...s.outbox].slice(0, 50) }));
  audit(who, "webhook-tested", `${hook.url}: ${delivery.status}`, [id]);
  return delivery;
}

/* ── Legal ────────────────────────────────────────────────────────────── */

export function saveLegalDraft(doc: LegalDocId, body: string) {
  editor("legal");
  updateOps((s) => ({ legal: { ...s.legal, [doc]: { ...s.legal[doc], draft: body } } }));
}

export function publishLegal(doc: LegalDocId, input: { summary: string; requireAcceptance: boolean }) {
  const who = editor("legal");
  const state = opsState().legal[doc];
  if (!state.draft.trim()) throw new ServiceError("The document is empty.");
  if (!input.summary.trim()) throw new ServiceError("Say in a line what changed.");
  const latest = latestVersion(state.versions);
  if (latest && latest.body === state.draft) throw new ServiceError("Nothing changed since the last version.");
  const version = { version: (latest?.version ?? 0) + 1, publishedAt: now(), summary: input.summary.trim(), body: state.draft, requireAcceptance: input.requireAcceptance, publishedBy: who.name };
  updateOps((s) => ({ legal: { ...s.legal, [doc]: { ...s.legal[doc], versions: [version, ...s.legal[doc].versions] } } }));
  const title = LEGAL_DOCS.find((d) => d.id === doc)!.title;
  audit(who, "legal-published", `${title} v${version.version}${input.requireAcceptance ? " (acceptance required)" : ""}`, [doc]);
  if (input.requireAcceptance) notifyPlatform({ at: now(), type: "settings", title: `${title} v${version.version} published`, detail: "School Admins accept it at their next sign-in. Track progress in Legal & Policies." });
  return version;
}

/** The signed-in School Admin accepts documents (from the acceptance prompt). */
export function acceptLegal(schoolId: SchoolId, docs: { docId: LegalDocId; version: number }[]) {
  const user = getSession().user;
  updateOps((s) => ({ acceptances: [...s.acceptances, ...docs.map((d) => ({ ...d, schoolId, userId: user.id, name: user.name, at: now() }))] }));
  const total = acceptanceTotals();
  for (const d of docs) {
    const t = total[d.docId];
    if (t && t.accepted === t.admins) notifyPlatform({ at: now(), type: "settings", title: `Every School Admin accepted ${LEGAL_DOCS.find((x) => x.id === d.docId)!.title}`, detail: `${t.accepted} of ${t.admins} accepted v${d.version}.` });
  }
}

/** For each document's latest version: how many School Admins (across schools) have accepted. */
export function acceptanceTotals(): Partial<Record<LegalDocId, { accepted: number; admins: number; version: number }>> {
  const { legal, acceptances } = opsState();
  const adminsBySchool = liveSchools().map((s) => ({ schoolId: s.id, admins: asSystem(() => withTenant(s.id, () => schoolAdmins())) }));
  const out: Partial<Record<LegalDocId, { accepted: number; admins: number; version: number }>> = {};
  for (const { id } of LEGAL_DOCS) {
    const latest = latestVersion(legal[id].versions);
    if (!latest?.requireAcceptance) continue;
    const admins = adminsBySchool.flatMap((s) => s.admins.map((userId) => `${s.schoolId}:${userId}`));
    const accepted = admins.filter((k) => acceptances.some((a) => a.docId === id && a.version === latest.version && `${a.schoolId}:${a.userId}` === k)).length;
    out[id] = { accepted, admins: admins.length, version: latest.version };
  }
  return out;
}

/* ── Danger zone (Super Admin; the UI asks for the 2-step code and typed confirmation) ── */

const superAdmin = (): Actor => actor("platform.settings.edit");

/** Emergency read-only mode for every school, or back to normal. */
export function setPaused(on: boolean) {
  const who = superAdmin();
  updateOps(() => ({ paused: on ? { at: now(), by: who.name } : null }));
  audit(who, on ? "platform-paused" : "platform-resumed", on ? "Every school is read-only (emergency)" : "Schools can make changes again");
}

/** Everyone in every school signs in again (the platform team stays signed in). */
export function forceSignOutAll() {
  const who = superAdmin();
  updateOps(() => ({ signOutBefore: now() }));
  audit(who, "sign-out-all", "Every school user was signed out");
}

/** Mock: the server would issue new gateway, email, AI and webhook secrets and retire the old ones. */
export function rotateSecrets(): number {
  const who = superAdmin();
  const count = 7 + opsState().webhooks.length;
  updateOps((s) => ({ webhooks: s.webhooks.map((w) => ({ ...w, secretSet: true })) }));
  audit(who, "secrets-rotated", `${count} platform secrets rotated (mock)`);
  return count;
}

export function resetAllTranslations(): number {
  const who = superAdmin();
  const count = resetTranslations();
  audit(who, "translations-reset", `${count} translation edits removed; every string is back to its original`);
  return count;
}

/** Closed schools whose retention has passed. */
export function purgeCandidates(retentionDays: number) {
  const cutoff = Date.now() - retentionDays * 86_400_000;
  return platformState().schools.filter((s) => s.status === "archived" && new Date((s as { archivedAt?: string }).archivedAt ?? s.createdAt).getTime() < cutoff);
}

export function purgeDeletedSchools(retentionDays: number): number {
  const who = superAdmin();
  const ids = new Set(purgeCandidates(retentionDays).map((s) => s.id));
  if (!ids.size) return 0;
  updatePlatform((s) => ({ schools: s.schools.filter((x) => !ids.has(x.id)), memberships: s.memberships.filter((m) => !ids.has(m.schoolId)) }));
  audit(who, "schools-purged", `${ids.size} closed ${ids.size === 1 ? "school" : "schools"} erased after retention`, [...ids]);
  return ids.size;
}
