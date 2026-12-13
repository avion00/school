/**
 * The Platform Settings sections: names, groups, descriptions, which part
 * builds them, and search over sections and settings.
 */
import { scoreMatch } from "../search";
import { PLATFORM_KEYS, platformDef, SCOPE_LABEL, type PlatformScope, type PlatformSectionId, type PlatformSettingDef } from "./schema";

export type PlatformGroupId = "product" | "security" | "communication" | "operations" | "system";

export const PLATFORM_GROUP_LABEL: Record<PlatformGroupId, string> = {
  product: "Product",
  security: "Security & Access",
  communication: "Communication & AI",
  operations: "Operations",
  system: "System",
};

export interface PlatformSectionInfo {
  id: PlatformSectionId;
  group: PlatformGroupId;
  label: string;
  description: string;
  keywords: string[];
  /** Built in Part B: shows "Coming next" until then. */
  later?: boolean;
}

const s = (id: PlatformSectionId, group: PlatformGroupId, label: string, description: string, keywords: string[] = [], later = false): PlatformSectionInfo => ({ id, group, label, description, keywords, later });

export const PLATFORM_SECTIONS: PlatformSectionInfo[] = [
  s("general", "product", "General & Branding", "Product name, logo, colours, support contacts and the sign-in page.", ["logo", "brand", "name", "login page", "company"]),
  s("domains", "product", "Domains & URLs", "The base domain, school addresses and custom domains.", ["url", "dns", "ssl", "subdomain", "domain"]),
  s("defaults", "product", "Defaults for New Schools", "Regional, theme, academic and notification settings a new school starts with.", ["template", "new school", "calendar", "theme"]),
  s("languages", "product", "Languages & Translations", "Languages people can choose and every translated word.", ["nepali", "translation", "i18n", "भाषा"]),
  s("security", "security", "Security Rules", "Passwords, lockout, sign-out, 2-step and the console's network rules.", ["password", "2fa", "lockout", "ip", "session"]),
  s("sign-in", "security", "Sign-in Methods", "How each kind of person signs in, codes, Google and sign-in links.", ["login", "otp", "google", "username", "magic link"]),
  s("team", "security", "Platform Team & Roles", "Who runs the platform, what each role can do and support access.", ["users", "invite", "roles", "support", "permissions"]),
  s("email", "communication", "Email", "The mail server, sender details and system email templates.", ["smtp", "dkim", "templates"]),
  s("sms", "communication", "SMS", "Gateways, sender IDs, cost per SMS and system SMS templates.", ["sender id", "gateway", "credits"]),
  s("push", "communication", "Push Notifications", "App notifications for parents and teachers.", ["push", "mobile"]),
  s("ai", "communication", "AI", "The AI switch, provider, features, limits and privacy.", ["ai", "assistant", "kill switch"]),
  s("flags", "operations", "Feature Flags", "Turn features on for some plans, schools or a share of schools.", ["rollout", "beta", "experiment"]),
  s("limits", "operations", "Limits & Quotas", "Upload sizes, storage, exports and message caps.", ["upload", "storage", "rate limit", "quota"]),
  s("data", "operations", "Data, Privacy & Backups", "Backups, retention, privacy requests and where data is hosted.", ["backup", "retention", "gdpr", "privacy"]),
  s("maintenance", "operations", "Maintenance & Announcements", "Maintenance windows, announcements, release notes and system status.", ["downtime", "banner", "release notes"]),
  s("integrations", "operations", "Integrations & API", "API keys, webhooks and connected services.", ["api key", "webhook", "developer"]),
  s("legal", "operations", "Legal & Policies", "Terms, privacy policy and who has accepted them.", ["terms", "privacy policy", "consent"]),
  s("history", "system", "Change History", "Every platform setting change, with rollback.", ["audit", "log", "undo", "revert"]),
  s("danger", "system", "Danger Zone", "Emergency actions for the whole platform.", ["emergency", "pause", "sign out all"]),
];

export const PLATFORM_GROUPS = Object.keys(PLATFORM_GROUP_LABEL) as PlatformGroupId[];

export const platformSectionInfo = (id: PlatformSectionId) => PLATFORM_SECTIONS.find((x) => x.id === id)!;

export const isPlatformSectionId = (id: string | undefined): id is PlatformSectionId => PLATFORM_SECTIONS.some((x) => x.id === id);

export const platformSettingsPath = (section: PlatformSectionId, field?: string) => `/platform/settings/${section}${field ? `?field=${encodeURIComponent(field)}` : ""}`;

/** The scopes a section's settings use, for the chips on its card. */
export function sectionScopes(section: PlatformSectionId): PlatformScope[] {
  const scopes = new Set(PLATFORM_KEYS.filter((k) => platformDef(k).section === section).map((k) => (platformDef(k) as PlatformSettingDef).scope));
  return (Object.keys(SCOPE_LABEL) as PlatformScope[]).filter((sc) => scopes.has(sc));
}

export interface PlatformSearchResult {
  id: string;
  section: PlatformSectionId;
  field: string | null;
  label: string;
  where: string;
  to: string;
  score: number;
}

export function searchPlatformSettings(query: string, { sections, limit = 20 }: { sections?: ReadonlySet<PlatformSectionId>; limit?: number } = {}): PlatformSearchResult[] {
  const open = (id: PlatformSectionId) => !sections || sections.has(id);
  const results: PlatformSearchResult[] = [];
  const where = (id: PlatformSectionId) => `${PLATFORM_GROUP_LABEL[platformSectionInfo(id).group]} · ${platformSectionInfo(id).label}`;
  for (const info of PLATFORM_SECTIONS) {
    if (!open(info.id)) continue;
    const score = scoreMatch(query, info.label, info.keywords, info.description);
    if (score) results.push({ id: info.id, section: info.id, field: null, label: info.label, where: PLATFORM_GROUP_LABEL[info.group], to: platformSettingsPath(info.id), score: score - 20 });
  }
  for (const key of PLATFORM_KEYS) {
    const def = platformDef(key) as PlatformSettingDef;
    if (!open(def.section)) continue;
    const score = scoreMatch(query, def.label, def.keywords, def.help);
    if (score) results.push({ id: key, section: def.section, field: key, label: def.label, where: where(def.section), to: platformSettingsPath(def.section, key), score });
  }
  return results.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label)).slice(0, limit);
}
