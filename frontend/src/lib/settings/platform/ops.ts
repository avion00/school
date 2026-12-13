/**
 * Pure rules for Platform Settings Part B: AI availability, feature flag
 * targeting, maintenance windows, SMS cost, upload limits, announcements and
 * policy acceptance. No stores here; services and hooks pass the facts in.
 */

/* ── AI ───────────────────────────────────────────────────────────────── */

export const AI_FEATURES = [
  { id: "meeting-briefs", label: "Meeting briefs", help: "A short brief before a parent meeting." },
  { id: "report-summaries", label: "Report summaries", help: "Plain-language summaries of reports and results." },
  { id: "paper-review", label: "Paper review", help: "Checks a question paper for balance and mistakes." },
  { id: "remarks", label: "Remarks drafting", help: "Drafts report card remarks for teachers to edit." },
  { id: "translation", label: "Translation", help: "English ↔ Nepali for notices and messages." },
  { id: "timetable", label: "Timetable suggestions", help: "Suggests fixes for clashes and gaps." },
  { id: "assistant", label: "Ask AI assistant", help: "The assistant in the top bar." },
  { id: "smart-search", label: "Smart search", help: "Understands searches typed in plain words." },
  { id: "feedback-summary", label: "Feedback summary", help: "Summarises survey and feedback answers." },
  { id: "insights", label: "Insights", help: "The ✨ insight cards on dashboards and lists." },
] as const;

export type AiFeatureId = (typeof AI_FEATURES)[number]["id"];

export interface AiFeatureConfig {
  enabled: boolean;
  /** Plan ids that include it; empty = every plan. */
  plans: string[];
  /** Requests per school per month; 0 = no limit. */
  monthlyLimit: number;
}

export type AiFeatures = Record<AiFeatureId, AiFeatureConfig>;

export const AI_UNAVAILABLE = "AI features are temporarily unavailable";

export const DEFAULT_AI_FEATURES: AiFeatures = Object.fromEntries(
  AI_FEATURES.map((f) => [f.id, { enabled: true, plans: f.id === "paper-review" || f.id === "timetable" ? ["plan-standard", "plan-premium", "plan-enterprise"] : [], monthlyLimit: f.id === "assistant" ? 2000 : 500 }]),
) as AiFeatures;

export interface AiFacts {
  /** The platform's kill switch. */
  global: boolean;
  features: Partial<AiFeatures>;
  /** The school's plan (null = no school, e.g. the console). */
  planId: string | null;
  /** The school's own "AI features" setting. */
  schoolOn: boolean;
  /** May schools turn AI off? When not, the school setting is ignored. */
  schoolsCanTurnOff: boolean;
}

export type AiOffReason = "global" | "plan" | "school" | "feature" | null;

/** Is an AI feature on for a school? Global switch → plan → school setting → feature toggle. */
export function aiAvailability(feature: AiFeatureId, facts: AiFacts): { enabled: boolean; reason: AiOffReason } {
  if (!facts.global) return { enabled: false, reason: "global" };
  const config = facts.features[feature] ?? DEFAULT_AI_FEATURES[feature];
  if (facts.planId && config.plans.length && !config.plans.includes(facts.planId)) return { enabled: false, reason: "plan" };
  if (facts.schoolsCanTurnOff && !facts.schoolOn) return { enabled: false, reason: "school" };
  if (!config.enabled) return { enabled: false, reason: "feature" };
  return { enabled: true, reason: null };
}

/* ── Feature flags ────────────────────────────────────────────────────── */

export type FlagType = "release" | "experiment" | "kill-switch" | "ops";
export type FlagStatus = "off" | "all" | "plans" | "schools" | "percent";

export interface PlatformFlag {
  key: string;
  name: string;
  description: string;
  type: FlagType;
  status: FlagStatus;
  plans: string[];
  schools: string[];
  /** 0–100, for "percent". */
  percent: number;
  /** Beta schools get every release flag that is on for anyone. */
  includeBeta: boolean;
  startsAt: string | null;
  endsAt: string | null;
  notes: string;
  owner: string;
  createdAt: string;
  changedAt: string;
  archived: boolean;
}

/** A stable number 0–99 for a flag and a school (FNV-1a), so a rollout never flickers. */
export function rolloutBucket(flagKey: string, schoolId: string): number {
  let h = 0x811c9dc5;
  for (const ch of `${flagKey}:${schoolId}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % 100;
}

export interface FlagSchool {
  id: string;
  planId: string | null;
  beta?: boolean;
}

/** Is a flag on for a school now? A kill switch that is "on" turns the feature OFF. */
export function flagMatches(flag: PlatformFlag, school: FlagSchool, now: string): boolean {
  if (flag.archived || flag.status === "off") return false;
  if (flag.startsAt && now < flag.startsAt) return false;
  if (flag.endsAt && now >= flag.endsAt) return false;
  if (flag.includeBeta && school.beta && flag.type === "release") return true;
  switch (flag.status) {
    case "all":
      return true;
    case "plans":
      return !!school.planId && flag.plans.includes(school.planId);
    case "schools":
      return flag.schools.includes(school.id);
    case "percent":
      return rolloutBucket(flag.key, school.id) < flag.percent;
  }
}

/** The feature a flag gates is usable: for a kill switch, matching means "switched off". */
export const flagAllows = (flag: PlatformFlag, school: FlagSchool, now: string) => (flag.type === "kill-switch" ? !flagMatches(flag, school, now) : flagMatches(flag, school, now));

/** Which schools a flag reaches (for "Will turn on for 7 schools"). */
export function flagReach(flag: PlatformFlag, schools: FlagSchool[], now: string): FlagSchool[] {
  return schools.filter((s) => flagMatches(flag, s, now));
}

/* ── Maintenance ─────────────────────────────────────────────────────── */

export interface MaintenanceWindow {
  enabled: boolean;
  scope: "all" | "selected";
  schoolIds: string[];
  message: string;
  /** ISO local "2026-12-13T02:00"; empty = from now. */
  from: string;
  /** Expected end; empty = until turned off. */
  until: string;
  /** School roles that keep working (the platform team always can). */
  roles: string[];
  notifyBefore: boolean;
}

export const DEFAULT_MAINTENANCE: MaintenanceWindow = { enabled: false, scope: "all", schoolIds: [], message: "We are updating SchoolOS. Please check back soon.", from: "", until: "", roles: [], notifyBefore: true };

export type MaintenanceState = "off" | "upcoming" | "live" | "ended";

/** Where a window stands for one school at `now` (both as local "YYYY-MM-DDTHH:mm" or ISO). */
export function maintenanceState(w: MaintenanceWindow, schoolId: string | null, now: string): MaintenanceState {
  if (!w.enabled) return "off";
  if (w.scope === "selected" && (!schoolId || !w.schoolIds.includes(schoolId))) return "off";
  const at = now.slice(0, 16);
  if (w.from && at < w.from.slice(0, 16)) return "upcoming";
  if (w.until && at >= w.until.slice(0, 16)) return "ended";
  return "live";
}

/* ── SMS ─────────────────────────────────────────────────────────────── */

/** Rupees for a number of SMS credits at a price in paisa. */
export const smsCostRupees = (credits: number, paisaPerSms: number) => Math.round(credits * paisaPerSms) / 100;

export const formatPaisa = (paisa: number) => `Rs ${(paisa / 100).toFixed(2)}`;

/* ── Uploads ─────────────────────────────────────────────────────────── */

export type UploadKind = "image" | "document" | "import";

export interface UploadLimits {
  imageMb: number;
  documentMb: number;
  importMb: number;
  allowedTypes: string[];
}

const IMAGE_EXT = [".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg"];
const IMPORT_EXT = [".csv", ".xlsx", ".xls", ".json"];

/** Which limit a file picker falls under, from its accepted extensions. */
export function uploadKind(accept: string): UploadKind {
  const exts = accept.split(",").map((e) => e.trim().toLowerCase());
  if (exts.length && exts.every((e) => IMPORT_EXT.includes(e))) return "import";
  if (exts.length && exts.every((e) => IMAGE_EXT.includes(e) || e.startsWith("image/"))) return "image";
  return "document";
}

/** The largest file allowed: the picker's own limit or the platform's, whichever is smaller. */
export function uploadMaxBytes(kind: UploadKind, own: number, limits: UploadLimits): number {
  const mb = kind === "image" ? limits.imageMb : kind === "import" ? limits.importMb : limits.documentMb;
  return Math.min(own, mb * 1024 * 1024);
}

/** The picker's extensions the platform allows. */
export function allowedExtensions(accept: string, limits: UploadLimits): string[] {
  const allowed = new Set(limits.allowedTypes.map((t) => t.toLowerCase()));
  return accept
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter((e) => !e.startsWith(".") || allowed.has(e));
}

/* ── Announcements ───────────────────────────────────────────────────── */

export type AnnouncementType = "info" | "warning" | "release";

export interface Announcement {
  id: string;
  title: string;
  message: string;
  type: AnnouncementType;
  audience: "all" | "plans" | "schools";
  plans: string[];
  schoolIds: string[];
  /** School roles that see it; empty = School Admins only. */
  roles: string[];
  startsAt: string;
  endsAt: string | null;
  dismissible: boolean;
  link: string;
  views: number;
  createdAt: string;
  createdBy: string;
}

export type AnnouncementStatus = "scheduled" | "live" | "ended";

export function announcementStatus(a: Announcement, now: string): AnnouncementStatus {
  if (now < a.startsAt) return "scheduled";
  if (a.endsAt && now >= a.endsAt) return "ended";
  return "live";
}

export interface Viewer {
  schoolId: string;
  planId: string | null;
  roleIds: string[];
}

/** Should this person see the announcement now? */
export function announcementFor(a: Announcement, viewer: Viewer, now: string): boolean {
  if (announcementStatus(a, now) !== "live") return false;
  if (a.audience === "plans" && (!viewer.planId || !a.plans.includes(viewer.planId))) return false;
  if (a.audience === "schools" && !a.schoolIds.includes(viewer.schoolId)) return false;
  const roles = a.roles.length ? a.roles : ["school-admin"];
  return viewer.roleIds.some((r) => roles.includes(r));
}

/* ── Legal ───────────────────────────────────────────────────────────── */

export const LEGAL_DOCS = [
  { id: "terms", title: "Terms of Service" },
  { id: "privacy", title: "Privacy Policy" },
  { id: "dpa", title: "Data Processing Agreement" },
  { id: "acceptable-use", title: "Acceptable Use Policy" },
  { id: "cookies", title: "Cookie Notice" },
] as const;

export type LegalDocId = (typeof LEGAL_DOCS)[number]["id"];

export interface LegalVersion {
  version: number;
  publishedAt: string;
  summary: string;
  body: string;
  requireAcceptance: boolean;
  publishedBy: string;
}

export interface LegalAcceptance {
  docId: LegalDocId;
  version: number;
  schoolId: string;
  userId: string;
  name: string;
  at: string;
}

export const latestVersion = (versions: LegalVersion[]) => versions.reduce<LegalVersion | null>((a, v) => (!a || v.version > a.version ? v : a), null);

/** Documents whose latest version this person must still accept. */
export function pendingAcceptances(docs: Partial<Record<LegalDocId, LegalVersion[]>>, accepted: LegalAcceptance[], userId: string): { docId: LegalDocId; version: LegalVersion }[] {
  const out: { docId: LegalDocId; version: LegalVersion }[] = [];
  for (const { id } of LEGAL_DOCS) {
    const latest = latestVersion(docs[id] ?? []);
    if (!latest?.requireAcceptance) continue;
    if (!accepted.some((a) => a.docId === id && a.userId === userId && a.version === latest.version)) out.push({ docId: id, version: latest });
  }
  return out;
}
