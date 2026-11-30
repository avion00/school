/**
 * Platform demo data: the platform's own staff and the templates new schools are
 * copied from.
 */
import { ANNAPURNA_ID, EVEREST_ID, HIMALAYAN_ID, SUNRISE_ID } from "@/lib/tenancy/ids";
import { DEFAULT_SECURITY_RULES, type SecurityRules } from "@/lib/access/security";
import type { Identity, PlatformUser } from "@/types/tenancy";

const identity = (id: string, name: string, email: string, phone: string, twoStep = false): Identity => ({
  id, name, email, phone, avatar: null, passwordMeta: { changedAt: null, mustChange: false }, twoStep,
});

export const OWNER_IDENTITY = "id-platform-owner";
export const SUPPORT_IDENTITY = "id-platform-support";

export const SEED_IDENTITIES: Identity[] = [
  identity(OWNER_IDENTITY, "Platform Owner", "owner@platform.test", "9800000001", true),
  identity(SUPPORT_IDENTITY, "Support Agent", "support@platform.test", "9800000002", true),
];

export const SEED_PLATFORM_USERS: PlatformUser[] = [
  { identityId: OWNER_IDENTITY, platformRoles: ["platform-super-admin"], status: "active" },
  { identityId: SUPPORT_IDENTITY, platformRoles: ["platform-support"], status: "active" },
];


/* ── Templates a new school is copied from ────────────────────────────── */

export interface SchoolTemplates {
  /** School settings a new school starts with (its own copy). */
  settings: Record<string, unknown>;
  feeCategoryIds: string[];
  subjectIds: string[];
  /** Holidays by id, from the national calendar. */
  holidayIds: string[];
  gradingScheme: "neb-letter-gpa";
  /** Message templates by id. */
  messageTemplateIds: string[];
  /** The security rules a new school starts with. */
  securityRules: SecurityRules;
  backupPolicy: { auto: boolean; time: string; keep: number };
}

export const SEED_TEMPLATES_FOR_SCHOOLS: SchoolTemplates = {
  settings: {
    "regional.calendar": "ad",
    "regional.language": "en",
    "regional.currencySymbol": "Rs",
    "appearance.primaryColor": "#1e6b45",
  },
  feeCategoryIds: ["tuition", "admission", "exam", "transport", "hostel", "library", "sports", "computer"],
  subjectIds: ["math", "science", "english", "nepali", "social", "computer", "hpe"],
  holidayIds: ["hol-buddha", "hol-republic", "hol-constitution", "hol-dashain", "hol-tihar", "hol-winter", "hol-prithvi", "hol-maghe", "hol-shivaratri", "hol-democracy", "hol-holi"],
  gradingScheme: "neb-letter-gpa",
  messageTemplateIds: ["tpl-absent", "tpl-late", "tpl-streak", "tpl-weekly", "tpl-fee", "tpl-receipt", "tpl-event", "tpl-emergency", "tpl-results", "tpl-birthday", "tpl-timetable", "tpl-welcome"],
  securityRules: DEFAULT_SECURITY_RULES,
  backupPolicy: { auto: true, time: "02:00", keep: 7 },
};

export const DEMO_SCHOOL_IDS = [SUNRISE_ID, HIMALAYAN_ID, EVEREST_ID, ANNAPURNA_ID];
