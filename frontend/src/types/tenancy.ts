/**
 * Multi-tenancy: each school is a tenant. Platform entities have no `schoolId`;
 * every school-level entity does.
 */

export type SchoolId = string;

/** The parts of the product a plan can switch on. Utilities are always on. */
export const MODULE_KEYS = ["dashboard", "students", "teachers", "attendance", "timetable", "exams", "finance", "communication", "reports", "users", "settings"] as const;
export type ModuleKey = (typeof MODULE_KEYS)[number];

/** Parts of a module a plan can leave out. */
export type PlanFeature = "communication.campaigns" | "reports.builder";

export type SchoolStatus = "trial" | "active" | "suspended" | "archived";

export interface SchoolLimits {
  students: number;
  staff: number;
  smsPerMonth: number;
  storageMb: number;
}

export interface School {
  id: SchoolId;
  /** For the web address: `{slug}.<domain>`. */
  slug: string;
  /** Short code typed at sign-in. */
  code: string;
  name: string;
  shortName: string;
  status: SchoolStatus;
  planId: string;
  enabledModules: ModuleKey[];
  /** Plan features that are NOT included. */
  excludedFeatures: PlanFeature[];
  limits: SchoolLimits;
  timezone: string;
  createdAt: string;
  createdBy: string;
  trialEndsAt?: string;
}

export interface Plan {
  id: string;
  name: string;
  modules: ModuleKey[];
  excludedFeatures: PlanFeature[];
  limits: SchoolLimits;
  priceNpr: number;
}

/** Base of every school-level entity. Stamped when the record is seeded or created. */
export interface TenantScoped {
  schoolId: SchoolId;
}

/** For entity types shared with the real API, where the server owns the school. */
export type MaybeTenantScoped = Partial<TenantScoped>;

/* ── People ───────────────────────────────────────────────────────────── */

/** One per person, whatever number of schools they belong to. */
export interface Identity {
  id: string;
  name: string;
  phone: string;
  email: string;
  avatar: string | null;
  passwordMeta: { changedAt: string | null; mustChange: boolean };
  twoStep: boolean;
}

export type MembershipStatus = "active" | "invited" | "deactivated";

/** A person's access to one school. */
export interface Membership extends TenantScoped {
  identityId: string;
  roles: { roleId: string; source: "manual" | "auto"; validUntil?: string | null }[];
  status: MembershipStatus;
  /** The school's own account record this membership signs in as. */
  userId: string;
  linkedRecord: { type: string; id: string | null };
}

export interface PlatformUser {
  identityId: string;
  platformRoles: string[];
  status: "active" | "deactivated";
}

/* ── Support sessions ─────────────────────────────────────────────────── */

/** "manage": a Platform Super Admin running the school, with no approval step. */
export type SupportMode = "read-only" | "full" | "manage";
export type SupportStatus = "pending" | "active" | "ended" | "expired" | "denied";

export interface SupportSession extends TenantScoped {
  id: string;
  platformUserId: string;
  platformUserName: string;
  mode: SupportMode;
  reason: string;
  status: SupportStatus;
  requestedAt: string;
  /** Milliseconds since the epoch: sessions expire on the real clock. */
  startedAt: number | null;
  expiresAt: number | null;
  durationMinutes: number;
  approvedBy?: string;
  endedAt?: number;
}
