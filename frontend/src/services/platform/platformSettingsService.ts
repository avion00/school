/**
 * Platform Settings: reading values, drafting changes across sections,
 * reviewing their impact, applying now or from a date, rollback, custom
 * domains, translations and the platform team. Every write checks the
 * actor's platform permissions and is written to the platform audit log;
 * changes that reach a school tell its School Admins (in-app and email).
 * The backend will replace these bodies and enforce the same rules.
 */
import { platformCan, type PlatformPermission, type PlatformRoleId } from "@/lib/access/platform";
import { formatDateTime } from "@/lib/format";
import { generatePlatformUsername } from "@/lib/auth/username";
import { temporaryPassword } from "@/lib/auth/password";
import { DEFAULT_SECURITY_RULES } from "@/lib/access/security";
import { draftChanges, makeChange, rollback, rollbackProblem, type DraftChange, type PlatformChange } from "@/lib/settings/platform/changes";
import { readRule } from "@/lib/settings/platform/enforce";
import type { MaintenanceWindow } from "@/lib/settings/platform/ops";
import { impactOf, type Impact, type SchoolValue } from "@/lib/settings/platform/impact";
import { platformDef, validatePlatform, type PlatformKey, type PlatformSectionId, type PlatformSettingDef, type PlatformValues } from "@/lib/settings/platform/schema";
import { withTenant } from "@/lib/tenancy/context";
import { getSession } from "@/services/accessSession";
import { db as accessDb } from "@/services/accessStore";
import { accountRecord, patchAccount, setPassword } from "@/services/auth/accountStore";
import { emitNotification } from "@/services/notify";
import { ServiceError } from "@/services/source";
import { schoolSetting, commitSettings } from "@/services/settingsStore";
import { asSystem } from "@/services/platform/accessPolicy";
import { identityById, platformUserOf } from "@/services/platform/authSession";
import { platformAudit } from "@/services/platform/platformAudit";
import { nextPlatformId, notifyPlatform, platformState, updatePlatform } from "@/services/platform/platformStore";
import {
  activateScheduled,
  nextSettingsId,
  platformNow,
  platformValues,
  settingsState,
  updatePlatformSettings,
  type CustomDomain,
  type TranslationStatus,
} from "@/services/platform/platformSettingsStore";
import { getMockSession } from "@/services/platform/sessionStore";
import type { PlatformUser, School } from "@/types/tenancy";

export interface Actor {
  id: string;
  name: string;
  role: string;
  roles: string[];
}

/** Integrations & API and Feature Flags: Developers may edit these too. */
export const DEVELOPER_SECTIONS: readonly PlatformSectionId[] = ["integrations", "flags"];

/** May someone with these platform roles change a section? */
export function canEditSection(roles: readonly string[], section: PlatformSectionId): boolean {
  if (platformCan(roles, "platform.settings.edit")) return true;
  return DEVELOPER_SECTIONS.includes(section) && platformCan(roles, "platform.settings.integrations");
}

function actorWith(check: (roles: string[]) => boolean): Actor {
  const session = getMockSession();
  const user = platformUserOf(session?.identityId);
  const identity = identityById(session?.identityId);
  if (session?.scope !== "platform" || !user || !identity) throw new ServiceError("Only platform staff can do that.");
  if (!check(user.platformRoles)) throw new ServiceError("You don't have access to change this.");
  return { id: identity.id, name: identity.name, role: user.platformRoles[0], roles: user.platformRoles };
}

export const actor = (permission: PlatformPermission) => actorWith((roles) => platformCan(roles, permission));
export const editor = (section: PlatformSectionId) => actorWith((roles) => canEditSection(roles, section));

export const audit = (who: Actor, action: string, item: string, targets: string[] = []) => platformAudit.record({ actor: { id: who.id, name: who.name, role: who.role }, action, item, targets });

/* ── Schools and their own values (for impact) ────────────────────────── */

export const liveSchools = (): School[] => platformState().schools.filter((s) => s.status !== "archived");

export const schoolAdmins = () => accessDb().users.filter((u) => u.status !== "deactivated" && u.roles.some((r) => r.roleId === "school-admin")).map((u) => u.id);

/** Each school's own value for what a platform key binds (its rule or its setting). */
function schoolValues(key: PlatformKey): SchoolValue[] {
  const def = platformDef(key) as PlatformSettingDef;
  return liveSchools().map((school) => {
    let value: unknown;
    try {
      if (def.schoolRule) value = asSystem(() => withTenant(school.id, () => readRule(getSession().ownRules ?? getSession().rules ?? DEFAULT_SECURITY_RULES, def.schoolRule!)));
      else if (def.schoolKey) value = asSystem(() => withTenant(school.id, () => schoolSetting(def.schoolKey!)));
    } catch {
      value = undefined;
    }
    return { schoolId: school.id, name: school.name, value };
  });
}

const impactCache = new Map<string, Impact>();
let impactVersion = "";

/** What changing a key from `before` to `after` does to schools. */
export function impactFor(key: PlatformKey, before: unknown, after: unknown, applyToExisting = false): Impact {
  const v = `${platformState().schools.length}:${settingsState().changes.length}`;
  if (v !== impactVersion) {
    impactCache.clear();
    impactVersion = v;
  }
  const cacheKey = JSON.stringify([key, before, after, applyToExisting]);
  const hit = impactCache.get(cacheKey);
  if (hit) return hit;
  const impact = impactOf(key, before, after, schoolValues(key), { applyToExisting });
  impactCache.set(cacheKey, impact);
  return impact;
}

/* ── Reading ──────────────────────────────────────────────────────────── */

export interface ReviewItem extends DraftChange {
  impact: Impact;
  applyToExisting: boolean;
  sensitive: boolean;
  problem: string | null;
}

export function reviewItems(): ReviewItem[] {
  const { drafts, pushExisting } = settingsState();
  return draftChanges(platformValues(), drafts).map((d) => {
    const push = pushExisting.includes(d.key);
    return { ...d, impact: impactFor(d.key, d.before, d.after, push), applyToExisting: push, sensitive: !!platformDef(d.key).sensitive, problem: validatePlatform(d.key, d.after) };
  });
}

export const pendingDraftCount = () => draftChanges(platformValues(), settingsState().drafts).length;

/** The newest applied or scheduled change in a section. */
export function lastChange(section: PlatformSectionId): PlatformChange | null {
  return settingsState().changes.find((c) => c.section === section && c.status !== "cancelled") ?? null;
}

export const scheduledChanges = () => settingsState().changes.filter((c) => c.status === "scheduled");

/* ── Drafts ───────────────────────────────────────────────────────────── */

export function setDraft<K extends PlatformKey>(key: K, value: PlatformValues[K] | unknown) {
  const def = platformDef(key) as PlatformSettingDef;
  if (def.readOnly) return;
  editor(def.section);
  updatePlatformSettings((s) => {
    const drafts = { ...s.drafts };
    if (JSON.stringify(platformValues()[key]) === JSON.stringify(value)) delete drafts[key];
    else drafts[key] = value;
    return { drafts, pushExisting: s.pushExisting.filter((k) => k in drafts) };
  });
}

export function setPushExisting(key: PlatformKey, on: boolean) {
  editor(platformDef(key).section);
  updatePlatformSettings((s) => ({ pushExisting: on ? [...new Set([...s.pushExisting, key])] : s.pushExisting.filter((k) => k !== key) }));
}

export function discardDrafts(keys?: readonly PlatformKey[]) {
  updatePlatformSettings((s) => {
    if (!keys) return { drafts: {}, pushExisting: [] };
    const drafts = { ...s.drafts };
    for (const k of keys) delete drafts[k];
    return { drafts, pushExisting: s.pushExisting.filter((k) => !keys.includes(k)) };
  });
}

/* ── Applying ─────────────────────────────────────────────────────────── */

const pretty = (key: PlatformKey) => platformDef(key).label;

/** Tell each affected school's admins, in their own school (in-app + email). */
function tellSchools(change: PlatformChange, impact: Impact) {
  if (!impact.affected.length) return;
  const product = platformValues()["brand.productName"] as string;
  for (const a of impact.affected) {
    asSystem(() =>
      withTenant(a.schoolId, () =>
        emitNotification("platform-setting-changed", {
          id: `${change.id}:${a.schoolId}`,
          auto: product,
          to: { userIds: schoolAdmins() },
          data: { product, setting: pretty(change.key), detail: `${change.beforeText} → ${change.afterText}`, when: formatDateTime(change.appliesFrom) },
        }),
      ),
    );
  }
}

/** A school default pushed to existing schools: written into each school's own settings. */
function pushToSchools(change: PlatformChange, impact: Impact) {
  const schoolKey = (platformDef(change.key) as PlatformSettingDef).schoolKey;
  if (!schoolKey || !change.applyToExisting) return;
  for (const a of impact.affected) {
    asSystem(() =>
      withTenant(a.schoolId, () => commitSettings([{ key: schoolKey, level: "school", target: null, before: a.before, after: change.after }], { auto: true })),
    );
  }
}

/** "Notify School Admins before maintenance": each affected school's admins hear about it (in-app and email). */
function warnMaintenance(w: MaintenanceWindow) {
  if (!w.enabled || !w.notifyBefore) return;
  const schools = w.scope === "all" ? liveSchools() : liveSchools().filter((s) => w.schoolIds.includes(s.id));
  const when = w.from ? formatDateTime(w.from) : "now";
  for (const school of schools) {
    asSystem(() => withTenant(school.id, () => emitNotification("maintenance-scheduled", { id: `pmaint:${w.from || "now"}:${school.id}`, to: { userIds: schoolAdmins() }, data: { title: "Maintenance is planned", message: `${w.message} From ${when}${w.until ? ` until ${formatDateTime(w.until)}` : ""}.` } })));
  }
}

/** What happens when a change takes effect (now, or when its time comes). */
function takeEffect(change: PlatformChange) {
  const impact = impactOf(change.key, change.before, change.after, schoolValues(change.key), { applyToExisting: change.applyToExisting });
  pushToSchools(change, impact);
  if (impact.mode === "conflicting" || impact.mode === "existing") tellSchools(change, impact);
  if (change.key === "maintenance.window") warnMaintenance(change.after as MaintenanceWindow);
}

export interface ApplyOptions {
  keys?: readonly PlatformKey[];
  /** ISO time; leave out to apply now. */
  appliesFrom?: string | null;
}

/** Apply (or schedule) the drafts. Sensitive ones must have passed the 2-step check in the UI. */
export function applyDrafts({ keys, appliesFrom }: ApplyOptions = {}): PlatformChange[] {
  const items = reviewItems().filter((i) => !keys || keys.includes(i.key));
  if (!items.length) return [];
  const bad = items.find((i) => i.problem);
  if (bad) throw new ServiceError(`${pretty(bad.key)}: ${bad.problem}`);
  const who = actorWith((roles) => items.every((i) => canEditSection(roles, i.section)));
  const at = platformNow();
  if (appliesFrom && appliesFrom <= at) throw new ServiceError("Choose a time in the future, or apply now.");
  const created = items.map((i) =>
    makeChange({ id: nextSettingsId("psc"), draft: i, at, appliesFrom, actor: { id: who.id, name: who.name }, impact: i.impact.summary, affected: i.impact.affected.length, applyToExisting: i.applyToExisting }),
  );
  updatePlatformSettings((s) => {
    const values = { ...s.values } as Record<string, unknown>;
    for (const c of created) if (c.status === "applied") values[c.key] = c.after;
    const drafts = { ...s.drafts };
    for (const c of created) delete drafts[c.key];
    return { values: values as PlatformValues, drafts, pushExisting: s.pushExisting.filter((k) => k in drafts), changes: [...created.slice().reverse(), ...s.changes] };
  });
  for (const c of created) {
    audit(who, c.status === "scheduled" ? "setting-scheduled" : "setting-changed", `${pretty(c.key)}: ${c.beforeText} → ${c.afterText}${c.status === "scheduled" ? ` (from ${formatDateTime(c.appliesFrom)})` : ""}`, [c.id]);
    if (c.status === "applied") takeEffect(c);
  }
  return created;
}

/** Save one value now, without the review step (used by rows that apply at once, e.g. lists managed in place). */
export function saveNow<K extends PlatformKey>(key: K, value: PlatformValues[K] | unknown): PlatformChange | null {
  setDraft(key, value);
  return applyDrafts({ keys: [key] })[0] ?? null;
}

/** Scheduled changes whose time has come: applied, audited, schools told. */
export function runScheduled(): PlatformChange[] {
  const activated = activateScheduled();
  for (const c of activated) {
    platformAudit.record({ actor: { id: "system", name: "Scheduled change", role: "system" }, action: "setting-activated", item: `${pretty(c.key)}: ${c.beforeText} → ${c.afterText}`, targets: [c.id] });
    notifyPlatform({ at: new Date().toISOString(), type: "school-status", title: `Scheduled change applied: ${pretty(c.key)}`, detail: `${c.beforeText} → ${c.afterText}` });
    takeEffect(c);
  }
  return activated;
}

export function rollbackChange(id: string): PlatformChange | null {
  const s = settingsState();
  const change = s.changes.find((c) => c.id === id);
  if (!change) throw new ServiceError("That change no longer exists.");
  const who = editor(change.section);
  const values = platformValues();
  const problem = rollbackProblem(change, values);
  if (problem) throw new ServiceError(problem);
  const impact = impactFor(change.key, change.after, change.before);
  const result = rollback(change, { values: s.values, changes: s.changes }, { id: nextSettingsId("psc"), at: platformNow(), actor: { id: who.id, name: who.name }, impact: impact.summary, affected: impact.affected.length });
  updatePlatformSettings(() => ({ values: result.values, changes: result.changes }));
  audit(who, change.status === "scheduled" ? "setting-cancelled" : "setting-rolled-back", `${pretty(change.key)}: back to ${change.beforeText}`, [change.id]);
  if (result.created) takeEffect(result.created);
  return result.created;
}

/* ── Domains ──────────────────────────────────────────────────────────── */

export interface DnsRecord {
  type: "CNAME" | "TXT";
  name: string;
  value: string;
}

export function dnsRecords(domain: CustomDomain | { domain: string; id: string }): DnsRecord[] {
  const base = platformValues()["domains.base"] as string;
  const host = domain.domain.split(".")[0];
  return [
    { type: "CNAME", name: host, value: `schools.${base}` },
    { type: "TXT", name: `_schoolos-verify.${host}`, value: `schoolos-verify=${domain.id.replace(/[^a-z0-9]/gi, "").slice(-12)}` },
  ];
}

const DOMAIN = /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export function addDomain(schoolId: string, domain: string): CustomDomain {
  const who = editor("domains");
  const clean = domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!DOMAIN.test(clean)) throw new ServiceError("Enter a domain like portal.school.edu.np.");
  if (clean.endsWith(platformValues()["domains.base"] as string)) throw new ServiceError("That is already one of the platform's own addresses.");
  if (settingsState().domains.some((d) => d.domain === clean)) throw new ServiceError("That domain is already added.");
  const school = liveSchools().find((s) => s.id === schoolId);
  if (!school) throw new ServiceError("Choose a school.");
  const record: CustomDomain = { id: nextSettingsId("dom"), schoolId, domain: clean, status: "pending", ssl: "waiting", addedAt: platformNow(), checkedAt: null };
  updatePlatformSettings((s) => ({ domains: [record, ...s.domains] }));
  audit(who, "domain-added", `${clean} for ${school.name}`, [schoolId]);
  return record;
}

/** Mock DNS check: a domain whose name contains "fail" fails; the others pass. */
export function verifyDomain(id: string): CustomDomain {
  const who = editor("domains");
  const found = settingsState().domains.find((d) => d.id === id);
  if (!found) throw new ServiceError("That domain was removed.");
  const ok = !found.domain.includes("fail");
  const next: CustomDomain = { ...found, status: ok ? "verified" : "failed", ssl: ok ? "active" : "failed", checkedAt: platformNow(), problem: ok ? undefined : "The CNAME record wasn't found. DNS changes can take up to an hour." };
  updatePlatformSettings((s) => ({ domains: s.domains.map((d) => (d.id === id ? next : d)) }));
  audit(who, ok ? "domain-verified" : "domain-check-failed", found.domain, [found.schoolId]);
  return next;
}

export function removeDomain(id: string) {
  const who = editor("domains");
  const found = settingsState().domains.find((d) => d.id === id);
  if (!found) return;
  updatePlatformSettings((s) => ({ domains: s.domains.filter((d) => d.id !== id) }));
  audit(who, "domain-removed", found.domain, [found.schoolId]);
}

/* ── Translations ─────────────────────────────────────────────────────── */

export function setTranslation(key: string, language: string, text: string, status: TranslationStatus = text.trim() ? "translated" : "missing") {
  const who = editor("languages");
  updatePlatformSettings((s) => {
    const edit = s.translations[key] ?? { text: {}, status: {}, by: who.name, at: platformNow() };
    return { translations: { ...s.translations, [key]: { text: { ...edit.text, [language]: text }, status: { ...edit.status, [language]: status }, by: who.name, at: platformNow() } } };
  });
  audit(who, "translation-edited", `${key} (${language})`);
}

/** Many at once (import): returns how many changed. */
export function importTranslations(rows: { key: string; language: string; text: string }[], known: ReadonlySet<string>): number {
  const who = editor("languages");
  const valid = rows.filter((r) => known.has(r.key) && r.text.trim());
  if (!valid.length) return 0;
  updatePlatformSettings((s) => {
    const translations = { ...s.translations };
    for (const r of valid) {
      const edit = translations[r.key] ?? { text: {}, status: {}, by: who.name, at: platformNow() };
      translations[r.key] = { text: { ...edit.text, [r.language]: r.text.trim() }, status: { ...edit.status, [r.language]: "translated" }, by: who.name, at: platformNow() };
    }
    return { translations };
  });
  audit(who, "translations-imported", `${valid.length} strings`);
  return valid.length;
}

/* ── Platform team ────────────────────────────────────────────────────── */

export interface TeamMember {
  identityId: string;
  name: string;
  email: string;
  roles: string[];
  status: "active" | "deactivated";
  twoStep: boolean;
  lastSignIn: string | null;
  username: string;
}

export function teamMembers(): TeamMember[] {
  const { identities, platformUsers } = platformState();
  return platformUsers.flatMap((u) => {
    const who = identities.find((i) => i.id === u.identityId);
    if (!who) return [];
    const r = accountRecord(who.id);
    return [{ identityId: who.id, name: who.name, email: r.email ?? who.email, roles: u.platformRoles, status: u.status, twoStep: r.twoStep ?? who.twoStep, lastSignIn: r.lastLoginAt ?? null, username: r.username ?? "" }];
  });
}

const activeSuperAdmins = (users = platformState().platformUsers) => users.filter((u) => u.status === "active" && u.platformRoles.includes("platform-super-admin"));

function guardLastSuperAdmin(next: PlatformUser[]) {
  if (!activeSuperAdmins(next).length) throw new ServiceError("At least one active Platform Super Admin must remain.");
}

export interface InviteResult {
  identityId: string;
  name: string;
  username: string;
  password: string;
  email: string;
}

export function inviteMember(input: { name: string; email: string; roles: PlatformRoleId[] }): InviteResult {
  const who = actor("platform.users.manage");
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (name.length < 3) throw new ServiceError("Enter their full name.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new ServiceError("Enter an email like name@schoolos.com.np.");
  if (!input.roles.length) throw new ServiceError("Choose at least one role.");
  if (platformState().identities.some((i) => i.email.toLowerCase() === email && platformState().platformUsers.some((u) => u.identityId === i.id))) throw new ServiceError("That person is already in the team.");
  const id = nextPlatformId("id-platform");
  const taken = new Set(teamMembers().map((m) => m.username).filter(Boolean));
  const username = generatePlatformUsername(name, taken);
  const values = platformValues();
  const password = temporaryPassword(values["brand.productName"] as string, { minLength: Math.max(10, values["security.passwordMinLength"] as number), requireUppercase: true, requireNumber: true, requireSymbol: !!values["security.requireSymbol"] });
  updatePlatform((s) => ({
    identities: [...s.identities, { id, name, phone: "", email, avatar: null, passwordMeta: { changedAt: null, mustChange: true }, twoStep: false }],
    platformUsers: [...s.platformUsers, { identityId: id, platformRoles: input.roles, status: "active" }],
  }));
  patchAccount(id, { username });
  setPassword(id, password, { temporary: true, mustChange: true, at: new Date().toISOString() });
  audit(who, "team-invited", `${name} (${input.roles.join(", ")})`, [id]);
  return { identityId: id, name, username, password, email };
}

export function setMemberRoles(identityId: string, roles: PlatformRoleId[]) {
  const who = actor("platform.users.manage");
  if (!roles.length) throw new ServiceError("Choose at least one role, or deactivate them instead.");
  const next = platformState().platformUsers.map((u) => (u.identityId === identityId ? { ...u, platformRoles: roles } : u));
  guardLastSuperAdmin(next);
  updatePlatform(() => ({ platformUsers: next }));
  audit(who, "team-roles-changed", `${identityById(identityId)?.name ?? identityId}: ${roles.join(", ")}`, [identityId]);
}

export function setMemberStatus(identityId: string, status: "active" | "deactivated") {
  const who = actor("platform.users.manage");
  if (status === "deactivated" && identityId === who.id) throw new ServiceError("You can't deactivate yourself.");
  const next = platformState().platformUsers.map((u) => (u.identityId === identityId ? { ...u, status } : u));
  guardLastSuperAdmin(next);
  updatePlatform(() => ({ platformUsers: next }));
  audit(who, status === "active" ? "team-reactivated" : "team-deactivated", identityById(identityId)?.name ?? identityId, [identityId]);
}

export function resetMemberTwoStep(identityId: string) {
  const who = actor("platform.users.manage");
  patchAccount(identityId, { twoStep: false });
  audit(who, "team-2step-reset", `${identityById(identityId)?.name ?? identityId}: will set up 2-step again at next sign-in`, [identityId]);
}

/** For tests and the UI: would this leave no active Super Admin? */
export const wouldRemoveLastSuperAdmin = (identityId: string, roles: readonly string[] | null) =>
  !activeSuperAdmins(platformState().platformUsers.map((u) => (u.identityId === identityId ? (roles ? { ...u, platformRoles: [...roles] } : { ...u, status: "deactivated" as const }) : u))).length;

export const platformSettingsService = {
  reviewItems,
  impactFor,
  setDraft,
  setPushExisting,
  discardDrafts,
  applyDrafts,
  saveNow,
  runScheduled,
  rollbackChange,
  addDomain,
  verifyDomain,
  removeDomain,
  setTranslation,
  importTranslations,
  inviteMember,
  setMemberRoles,
  setMemberStatus,
  resetMemberTwoStep,
};
