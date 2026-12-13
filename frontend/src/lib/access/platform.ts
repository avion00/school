/**
 * The platform level's own permissions and roles. Separate from the school
 * catalogue on purpose. Only `platform.schools.manage` (Super Admin) reaches
 * inside a school; everyone else goes through a support session.
 */
export const PLATFORM_PERMISSIONS = [
  "platform.dashboard.view",
  "platform.schools.view",
  "platform.schools.create",
  "platform.schools.edit",
  "platform.schools.suspend",
  "platform.schools.delete",
  /** Full control inside every school: its records, people and settings. */
  "platform.schools.manage",
  "platform.plans.manage",
  /** Plans & Billing: revenue, subscriptions, invoices and payments (read). */
  "platform.billing.view",
  "platform.subscriptions.manage",
  "platform.invoices.manage",
  /** Verify and refund payments. */
  "platform.payments.manage",
  /** VAT, invoice numbering, reminders and payment settings. */
  "platform.billing.settings",
  "platform.templates.manage",
  "platform.support.access",
  "platform.support.full",
  "platform.users.manage",
  "platform.settings.view",
  "platform.settings.edit",
  /** Integrations & API and Feature Flags only (Developers). */
  "platform.settings.integrations",
  "platform.audit.view",
] as const;

export type PlatformPermission = (typeof PLATFORM_PERMISSIONS)[number];

export const SENSITIVE_PLATFORM_PERMISSIONS: readonly PlatformPermission[] = [
  "platform.support.access", "platform.support.full", "platform.settings.edit", "platform.settings.integrations", "platform.schools.manage", "platform.payments.manage", "platform.billing.settings",
];

export type PlatformRoleId = "platform-super-admin" | "platform-support" | "platform-billing" | "platform-developer";

export interface PlatformRole {
  id: PlatformRoleId;
  name: string;
  description: string;
  permissions: readonly PlatformPermission[];
}

export const PLATFORM_ROLES: PlatformRole[] = [
  { id: "platform-super-admin", name: "Platform Super Admin", description: "The product owner: everything on the platform.", permissions: PLATFORM_PERMISSIONS },
  { id: "platform-support", name: "Platform Support", description: "Helps schools through support sessions, read-only unless a school approves more.", permissions: ["platform.dashboard.view", "platform.schools.view", "platform.support.access", "platform.support.full", "platform.billing.view", "platform.settings.view"] },
  { id: "platform-billing", name: "Platform Billing", description: "Plans, subscriptions, invoices and payments.", permissions: ["platform.dashboard.view", "platform.schools.view", "platform.billing.view", "platform.plans.manage", "platform.subscriptions.manage", "platform.invoices.manage", "platform.payments.manage"] },
  { id: "platform-developer", name: "Platform Developer", description: "Reads the platform's settings and audit log; changes Integrations and Feature Flags.", permissions: ["platform.dashboard.view", "platform.schools.view", "platform.audit.view", "platform.settings.view", "platform.settings.integrations"] },
];

export const platformPermissions = (roleIds: readonly string[]): Set<PlatformPermission> => new Set(PLATFORM_ROLES.filter((r) => roleIds.includes(r.id)).flatMap((r) => r.permissions));

export const platformCan = (roleIds: readonly string[], permission: PlatformPermission) => platformPermissions(roleIds).has(permission);

export const platformRoleName = (id: string) => PLATFORM_ROLES.find((r) => r.id === id)?.name ?? id;
