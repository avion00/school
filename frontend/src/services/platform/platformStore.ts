/**
 * Platform data: schools, plans, people (identities, memberships, platform
 * users), support sessions, platform settings and platform notifications.
 * Nothing here belongs to one school's partition. Saved to `sms:platform:state`.
 */
import { z } from "zod";

import { idTag } from "@/lib/tenancy/ids";
import { browserStorage, platformKey, readJson, removeKey, writeJson } from "@/lib/tenancy/storage";
import { DEMO_PLANS, DEMO_SCHOOLS, registerEmptySchool } from "@/mocks/schools";
import { SEED_IDENTITIES, SEED_PLATFORM_USERS, SEED_TEMPLATES_FOR_SCHOOLS, type SchoolTemplates } from "@/mocks/platform";
import type { Identity, Membership, Plan, PlatformUser, School, SchoolId, SupportSession } from "@/types/tenancy";

export interface PlatformSettings {
  productName: string;
  logo: string | null;
  baseDomain: string;
  platformSubdomain: string;
  /** Defaults under every school's own settings ("Platform default"). */
  defaults: Record<string, unknown>;
  /** Copied into a school when it is created. */
  templates: SchoolTemplates;
  /** Masked placeholders; real keys live only on the server. */
  gateways: { sms: { provider: string; token: string }; payments: { provider: string; secret: string } };
}

export interface PlatformNotification {
  id: string;
  at: string;
  type: "school-created" | "trial-ending" | "support-requested" | "support-decided" | "school-status" | "billing" | "settings";
  title: string;
  detail: string;
  schoolId?: SchoolId;
  read: boolean;
}

/** A school created here keeps its own copy of what it was created from. */
export interface CreatedSchool {
  schoolId: SchoolId;
  adminName: string;
  adminEmail: string;
  adminPhone: string;
  templates: SchoolTemplates;
}

export interface PlatformState {
  version: 1;
  schools: School[];
  plans: Plan[];
  identities: Identity[];
  memberships: Membership[];
  platformUsers: PlatformUser[];
  supportSessions: SupportSession[];
  notifications: PlatformNotification[];
  created: CreatedSchool[];
  /** Schools deleted for good: demo schools stay gone after a reload. */
  deleted?: SchoolId[];
  settings: PlatformSettings;
  seq: number;
}

const KEY = platformKey("state");

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  productName: "SchoolOS",
  logo: null,
  baseDomain: "schoolos.com.np",
  platformSubdomain: "admin",
  defaults: {},
  templates: SEED_TEMPLATES_FOR_SCHOOLS,
  gateways: { sms: { provider: "Sparrow SMS", token: "••••••••" }, payments: { provider: "eSewa", secret: "••••••••" } },
};

/** What a saved copy must look like; anything else falls back to the defaults. */
const SETTINGS_SCHEMA = z.object({
  productName: z.string().min(1),
  logo: z.string().nullable(),
  baseDomain: z.string().regex(/^[a-z0-9.-]+$/),
  platformSubdomain: z.string().regex(/^[a-z0-9-]+$/),
  defaults: z.record(z.unknown()),
  templates: z.object({
    settings: z.record(z.unknown()),
    feeCategoryIds: z.array(z.string()),
    subjectIds: z.array(z.string()),
    holidayIds: z.array(z.string()),
    gradingScheme: z.literal("neb-letter-gpa"),
    messageTemplateIds: z.array(z.string()),
    securityRules: z.object({ twoStepForSensitive: z.boolean() }).passthrough(),
    backupPolicy: z.object({ auto: z.boolean(), time: z.string(), keep: z.number().int().positive() }),
  }),
  gateways: z.object({ sms: z.object({ provider: z.string(), token: z.string() }), payments: z.object({ provider: z.string(), secret: z.string() }) }),
});

export const validPlatformSettings = (value: unknown) => SETTINGS_SCHEMA.safeParse(value).success;

const seed = (): PlatformState => ({
  version: 1,
  schools: structuredClone(DEMO_SCHOOLS),
  plans: structuredClone(DEMO_PLANS),
  identities: structuredClone(SEED_IDENTITIES),
  memberships: [],
  platformUsers: structuredClone(SEED_PLATFORM_USERS),
  supportSessions: [],
  notifications: [
    { id: "pn-1", at: "2025-11-26T08:00:00", type: "trial-ending", title: "Everest English School's trial ends soon", detail: "12 days left on the trial", schoolId: DEMO_SCHOOLS[2].id, read: false },
  ],
  created: [],
  settings: structuredClone(DEFAULT_PLATFORM_SETTINGS),
  seq: 1,
});

function register(record: CreatedSchool, school: School) {
  registerEmptySchool({ schoolId: school.id, name: school.name, shortName: school.shortName, slug: school.slug, adminName: record.adminName, adminEmail: record.adminEmail, templates: record.templates });
}

function load(): PlatformState {
  const saved = readJson<PlatformState | null>(KEY, null);
  if (!saved || saved.version !== 1 || !Array.isArray(saved.schools)) return seed();
  const fresh = seed();
  const settings = { ...fresh.settings, ...saved.settings };
  const state: PlatformState = {
    ...fresh,
    ...saved,
    // Demo schools added since this copy was saved appear too, unless deleted.
    schools: [...saved.schools, ...fresh.schools.filter((s) => !saved.schools.some((x) => x.id === s.id) && !saved.deleted?.includes(s.id))],
    settings: validPlatformSettings(settings) ? settings : fresh.settings,
  };
  for (const record of state.created) {
    const school = state.schools.find((s) => s.id === record.schoolId);
    if (school) register(record, school);
  }
  return state;
}

let state = load();
let version = 0;
const listeners = new Set<() => void>();

export const platformState = () => state;
export const platformVersion = () => version;

export function subscribePlatform(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The one way platform data changes: saved and announced. */
export function updatePlatform(change: (current: PlatformState) => Partial<PlatformState>) {
  state = { ...state, ...change(state) };
  version++;
  writeJson(KEY, state);
  listeners.forEach((l) => l());
}

export function nextPlatformId(prefix: string): string {
  const n = state.seq;
  state = { ...state, seq: n + 1 };
  return `${prefix}-${Date.now().toString(36)}${n}`;
}

export const schools = () => state.schools;
export const findSchool = (id: SchoolId | null | undefined) => state.schools.find((s) => s.id === id) ?? null;
export function requireSchool(id: SchoolId): School {
  const school = findSchool(id);
  if (!school) throw new Error("That school no longer exists.");
  return school;
}

export const saveSchool = (school: School) => updatePlatform((s) => ({ schools: s.schools.map((x) => (x.id === school.id ? school : x)) }));

/** Adds a school and registers what its first records are made from. */
export function addSchool(school: School, record: CreatedSchool) {
  if (!idTag(school.id)) throw new Error("A new school needs its own id.");
  register(record, school);
  updatePlatform((s) => ({ schools: [...s.schools, school], created: [...s.created, record] }));
}

export function notifyPlatform(input: Omit<PlatformNotification, "id" | "read">) {
  const id = nextPlatformId("pn");
  updatePlatform((s) => ({ notifications: [{ ...input, id, read: false }, ...s.notifications].slice(0, 100) }));
}

/**
 * Removes a school and everything saved in its partition. Its people lose their
 * memberships and any support session for it ends.
 */
export function removeSchool(id: SchoolId) {
  requireSchool(id);
  const storage = browserStorage();
  if (storage) {
    const prefix = `sms:${id}:`;
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter((k): k is string => !!k && k.startsWith(prefix));
    keys.forEach((k) => removeKey(k));
  }
  updatePlatform((s) => ({
    schools: s.schools.filter((x) => x.id !== id),
    created: s.created.filter((x) => x.schoolId !== id),
    memberships: s.memberships.filter((m) => m.schoolId !== id),
    supportSessions: s.supportSessions.map((x) => (x.schoolId === id && (x.status === "active" || x.status === "pending") ? { ...x, status: "ended" as const, endedAt: Date.now() } : x)),
    notifications: s.notifications.filter((n) => n.schoolId !== id),
    deleted: [...new Set([...(s.deleted ?? []), id])],
  }));
}

/** Tests: back to the demo's first day. */
export function resetPlatformStore() {
  removeKey(KEY);
  state = seed();
  version++;
  listeners.forEach((l) => l());
}
