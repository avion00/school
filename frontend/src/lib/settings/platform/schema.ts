/**
 * The registry of platform settings: what each one is called, what it does,
 * its default, how it is checked and how far it reaches (its scope).
 *
 * Scopes:
 * - platform-only: the product itself (name, domains, the console's own rules).
 * - school-default: copied into a school when it is created; the school may change it.
 * - school-enforced: every school follows it; with `enforce` "min"/"max"/"on" a
 *   school may be stricter but never weaker, with "lock" it can't change it at all.
 * - per-plan / per-school: set for some plans or schools only (Part B).
 */
import { z } from "zod";

import { ALL_FEATURES, FEATURE_LABEL, settingDef, type SettingKey } from "../schema";
import { AI_FEATURES, DEFAULT_AI_FEATURES, DEFAULT_MAINTENANCE, type AiFeatures, type MaintenanceWindow } from "./ops";

export type PlatformScope = "platform-only" | "school-default" | "school-enforced" | "per-plan" | "per-school";

/**
 * How an enforced value binds a school:
 * min — the school's number may be higher, not lower (password length);
 * max — lower, not higher (wrong passwords before a lock);
 * on — when the platform turns it on, the school can't turn it off;
 * lock — the school always gets the platform's value.
 */
export type EnforceKind = "min" | "max" | "on" | "lock";

export type PlatformSectionId =
  | "general"
  | "domains"
  | "defaults"
  | "languages"
  | "security"
  | "sign-in"
  | "team"
  | "email"
  | "sms"
  | "push"
  | "ai"
  | "flags"
  | "limits"
  | "data"
  | "maintenance"
  | "integrations"
  | "legal"
  | "history"
  | "danger";

export type PlatformSettingType = "string" | "enum" | "boolean" | "number" | "color" | "time" | "image" | "list" | "json" | "secret";

export interface PlatformOption {
  value: string;
  label: string;
}

export interface PlatformSettingDef<T = unknown> {
  section: PlatformSectionId;
  label: string;
  /** One line: what it does. */
  help: string;
  type: PlatformSettingType;
  default: T;
  schema: z.ZodType<T>;
  scope: PlatformScope;
  enforce?: EnforceKind;
  /** The value's own limits (what the platform may set). */
  min?: number;
  max?: number;
  /** "characters", "minutes": used in plain-language examples. */
  unit?: string;
  options?: readonly PlatformOption[];
  /** Saving asks for a 2-step code. */
  sensitive?: boolean;
  keywords?: readonly string[];
  /** The school setting this value becomes (defaults copied at creation). */
  schoolKey?: SettingKey;
  /** The school's security rule it binds ("password.minLength", "twoStepRoles:principal"). */
  schoolRule?: string;
  /** Only the platform console uses it: no school is affected. */
  consoleOnly?: boolean;
  /** Shown but never editable here ("Always on"). */
  readOnly?: boolean;
}

type Extra<T> = Partial<Omit<PlatformSettingDef<T>, "section" | "label" | "help" | "default" | "schema" | "type">>;

const define = <T>(type: PlatformSettingType, section: PlatformSectionId, label: string, help: string, value: T, schema: z.ZodType<T>, extra: Extra<T> = {}): PlatformSettingDef<T> => ({
  type,
  section,
  label,
  help,
  default: value,
  schema,
  scope: "platform-only",
  ...extra,
});

const text = (section: PlatformSectionId, label: string, help: string, value: string, extra: Extra<string> = {}, schema: z.ZodType<string> = z.string().max(200, "Keep it under 200 characters.")) =>
  define("string", section, label, help, value, schema, extra);
const required = (label: string, max = 120) => z.string().trim().min(1, `Enter the ${label.toLowerCase()}.`).max(max, `Keep it under ${max} characters.`);
const flag = (section: PlatformSectionId, label: string, help: string, value: boolean, extra: Extra<boolean> = {}) => define("boolean", section, label, help, value, z.boolean(), extra);
const num = (section: PlatformSectionId, label: string, help: string, value: number, min: number, max: number, extra: Extra<number> = {}) =>
  define("number", section, label, help, value, z.number({ invalid_type_error: "Enter a number." }).int("Enter a whole number.").min(min, `Use ${min} or more.`).max(max, `Use ${max} or less.`), { min, max, ...extra });
const choice = <T extends string>(section: PlatformSectionId, label: string, help: string, value: T, options: readonly { value: T; label: string }[], extra: Extra<T> = {}) =>
  define("enum", section, label, help, value, z.enum(options.map((o) => o.value) as [T, ...T[]]) as unknown as z.ZodType<T>, { options, ...extra });
const list = (section: PlatformSectionId, label: string, help: string, value: string[], item: z.ZodType<string> = z.string().min(1), extra: Extra<string[]> = {}) =>
  define("list", section, label, help, value, z.array(item), extra);
const image = (section: PlatformSectionId, label: string, help: string) =>
  define<string | null>("image", section, label, help, null, z.string().refine((v) => /^(data:image\/|https?:\/\/|blob:|\/)/.test(v), "Choose a picture file.").nullable());
const secret = (section: PlatformSectionId, label: string, help: string, extra: Extra<string> = {}) => define("secret", section, label, help, "", z.string().max(500), { sensitive: true, ...extra });

const HEX = /^#[0-9a-fA-F]{6}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const email = z.union([z.literal(""), z.string().email("Enter an email like support@schoolos.com.np.")]);
const url = z.union([z.literal(""), z.string().regex(/^(https?:\/\/)?[\w-]+(\.[\w-]+)+([/?#].*)?$/, "Enter a web address like www.schoolos.com.np.")]);
const domain = z.string().regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/, "Use a domain like schoolos.com.np.");
const label = z.string().regex(/^[a-z0-9-]{1,30}$/, "Use small letters, numbers and dashes.");

/** A school setting offered as a default for new schools: its name, help and check come from the school registry. */
function fromSchool<K extends SettingKey>(schoolKey: K, help?: string): PlatformSettingDef {
  const def = settingDef(schoolKey);
  const type: PlatformSettingType = def.type === "font" || def.type === "date" || def.type === "action" ? "string" : def.type === "json" ? (Array.isArray(def.default) ? "list" : "json") : def.type;
  return { section: "defaults", label: def.label, help: help ?? def.help, type, default: def.default, schema: def.schema as z.ZodType<unknown>, scope: "school-default", options: def.options, keywords: def.keywords, schoolKey };
}

const DEFAULT_KEYS = [
  "regional.calendar",
  "regional.dateFormat",
  "regional.timeFormat",
  "regional.timeZone",
  "regional.currencySymbol",
  "regional.numberGrouping",
  "regional.fiscalYearStart",
  "regional.language",
  "appearance.primaryColor",
  "appearance.fontFamily",
  "appearance.fontSize",
  "appearance.density",
  "appearance.mode",
  "messaging.channels",
  "messaging.quietEnabled",
  "messaging.quietFrom",
  "messaging.quietTo",
] as const satisfies readonly SettingKey[];

type DefaultKey = `defaults.${(typeof DEFAULT_KEYS)[number]}`;
const SCHOOL_DEFAULTS = Object.fromEntries(DEFAULT_KEYS.map((k) => [`defaults.${k}`, fromSchool(k)])) as Record<DefaultKey, PlatformSettingDef>;

export const LANGUAGES: PlatformOption[] = [
  { value: "en", label: "English" },
  { value: "ne", label: "Nepali (नेपाली)" },
  { value: "mai", label: "Maithili (मैथिली)" },
  { value: "new", label: "Newari (नेपाल भाषा)" },
  { value: "hi", label: "Hindi (हिन्दी)" },
];

export const WEEKDAYS: PlatformOption[] = [
  { value: "sun", label: "Sun" },
  { value: "mon", label: "Mon" },
  { value: "tue", label: "Tue" },
  { value: "wed", label: "Wed" },
  { value: "thu", label: "Thu" },
  { value: "fri", label: "Fri" },
  { value: "sat", label: "Sat" },
];

export const IDENTIFIERS = ["username", "email", "phone"] as const;
export type Identifier = (typeof IDENTIFIERS)[number];
export const USER_TYPES = [
  { value: "platform", label: "Platform team" },
  { value: "staff", label: "School staff" },
  { value: "students", label: "Students" },
  { value: "parents", label: "Parents" },
] as const;
export type UserTypeId = (typeof USER_TYPES)[number]["value"];
export type IdentifierRules = Record<UserTypeId, Identifier[]>;

const identifierList = z.array(z.enum(IDENTIFIERS)).min(1, "Allow at least one way to sign in.");

export const PLATFORM_SETTINGS = {
  /* ── General & Branding ─────────────────────────────────────────────── */
  "brand.productName": text("general", "Product name", "Shown on the sign-in page, the console, emails and browser tabs.", "SchoolOS", { keywords: ["name", "title", "brand"] }, required("product name", 40)),
  "brand.tagline": text("general", "Tagline", "One short line under the product name.", "Run your whole school in one place.", { keywords: ["slogan"] }),
  "brand.logoLight": image("general", "Logo (light backgrounds)", "Used on white pages, emails and printouts."),
  "brand.logoDark": image("general", "Logo (dark backgrounds)", "Used in dark mode and on the sign-in picture."),
  "brand.favicon": image("general", "Browser tab icon", "The small icon in the browser tab. A square picture works best."),
  "brand.color": define("color", "general", "Brand colour", "The console's accent and the colour on emails and the sign-in page.", "#1e6b45", z.string().regex(HEX, "Use a colour like #1e6b45."), { keywords: ["colour", "color", "theme"] }),
  "brand.supportEmail": define("string", "general", "Support email", "Where schools write for help. Shown in emails and the help panel.", "support@schoolos.com.np", email, { keywords: ["help", "contact"] }),
  "brand.supportPhone": text("general", "Support phone", "The number schools call for help.", "01-5970000", { keywords: ["help", "contact", "call"] }),
  "brand.whatsapp": text("general", "Support WhatsApp", "A WhatsApp number for quick questions. Leave empty to hide it.", "9801234567", { keywords: ["chat", "viber"] }),
  "brand.website": define("string", "general", "Website", "The product's public website.", "https://schoolos.com.np", url),
  "company.name": text("general", "Company name", "The legal name on invoices, receipts and the terms. Billing uses the same details.", "SchoolOS Pvt. Ltd.", { keywords: ["legal", "invoice", "billing"] }, required("company name")),
  "company.address": text("general", "Company address", "Printed on invoices and receipts.", "Kupondole, Lalitpur, Bagmati Province, Nepal", { keywords: ["invoice", "billing"] }),
  "company.pan": text("general", "Company PAN / VAT number", "Printed on tax invoices.", "609876543", { keywords: ["vat", "tax", "pan"] }),
  "login.background": image("general", "Sign-in picture", "The picture beside the sign-in form. Leave empty for the standard scene."),
  "login.headline": text("general", "Sign-in headline", "The large line beside the sign-in form.", "Everything your school runs on, in one calm place.", { keywords: ["login", "welcome"] }),
  "login.benefits": list("general", "Benefit lines", "Up to four short lines under the headline.", ["Attendance, fees and results in one place", "Parents stay informed by app and SMS", "Works in English and Nepali, AD and BS"], z.string().min(1).max(80), { keywords: ["login", "bullets"] }),
  "login.trustedText": text("general", "Trust line", "A short line under the benefits.", "Trusted by schools across Nepal", { keywords: ["login", "social proof"] }),
  "login.showSchoolLogo": flag("general", "Show the school's logo after sign-in", "Once someone signs in, the sidebar shows their school's logo instead of the product's.", true, { scope: "school-default", keywords: ["logo", "branding"] }),
  "email.senderName": text("general", "Email sender name", "The name people see on emails from the platform.", "SchoolOS", { keywords: ["from", "email"] }, required("sender name", 60)),

  /* ── Domains & URLs ─────────────────────────────────────────────────── */
  "domains.base": define("string", "domains", "Base domain", "Every school's address ends with this.", "schoolos.com.np", domain, { sensitive: true, keywords: ["url", "dns", "address"] }),
  "domains.console": define("string", "domains", "Console address", "The part before the base domain for this console.", "admin", label, { sensitive: true, consoleOnly: true, keywords: ["subdomain", "url"] }),
  "domains.pattern": choice("domains", "School address pattern", "How a school's own address is made from its short name.", "{slug}.{base}", [
    { value: "{slug}.{base}", label: "sunrise.schoolos.com.np" },
    { value: "{base}/{slug}", label: "schoolos.com.np/sunrise" },
  ], { keywords: ["url", "slug", "subdomain"] }),
  "domains.reserved": list("domains", "Reserved names", "Short names no school can take, so they never clash with the product's own pages.", ["admin", "api", "app", "www", "mail", "help", "support", "status", "billing", "docs", "login"], label, { keywords: ["slug", "blocked"] }),
  "domains.wwwRedirect": flag("domains", "Send www to the main address", "www.schoolos.com.np opens schoolos.com.np.", true, { keywords: ["redirect"] }),

  /* ── Defaults for New Schools ──────────────────────────────────────── */
  ...SCHOOL_DEFAULTS,
  "defaults.workingDays": list("defaults", "Working days", "The school week a new school starts with.", ["sun", "mon", "tue", "wed", "thu", "fri"], z.enum(["sun", "mon", "tue", "wed", "thu", "fri", "sat"]) as unknown as z.ZodType<string>, { scope: "school-default", options: WEEKDAYS }),
  "defaults.schoolFrom": define("time", "defaults", "School starts", "The first bell for a new school.", "10:00", z.string().regex(TIME, "Choose a time."), { scope: "school-default", keywords: ["hours", "bell"] }),
  "defaults.schoolTo": define("time", "defaults", "School ends", "The last bell for a new school.", "16:00", z.string().regex(TIME, "Choose a time."), { scope: "school-default", keywords: ["hours", "bell"] }),
  "defaults.bellTemplate": choice("defaults", "Bell schedule", "The periods and breaks a new school starts with.", "eight-periods", [
    { value: "eight-periods", label: "8 periods, 45 minutes, one lunch break" },
    { value: "seven-periods", label: "7 periods, 50 minutes, two short breaks" },
    { value: "morning-shift", label: "Morning shift (6 periods)" },
  ], { scope: "school-default", keywords: ["timetable", "periods"] }),
  "defaults.gradingTemplate": choice("defaults", "Grading scheme", "How marks become grades in a new school.", "neb-letter-gpa", [{ value: "neb-letter-gpa", label: "NEB letter grades and GPA" }], { scope: "school-default", keywords: ["grades", "gpa", "exams"] }),
  "defaults.feeTemplate": choice("defaults", "Fee categories", "The fee heads a new school starts with. Edit the list itself in Templates.", "standard", [
    { value: "standard", label: "Standard (admission, tuition, exam, transport…)" },
    { value: "minimal", label: "Minimal (admission and tuition)" },
  ], { scope: "school-default", keywords: ["finance", "fees"] }),
  "defaults.roleFeatures": list("defaults", "What parents and students can do", "The app features a new school turns on for parents and students.", [...ALL_FEATURES], z.enum(ALL_FEATURES as [string, ...string[]]), { scope: "school-default", options: ALL_FEATURES.map((f) => ({ value: f, label: `${f.startsWith("parent") ? "Parents" : "Students"}: ${FEATURE_LABEL[f].toLowerCase()}` })), keywords: ["parent app", "student app", "role preferences"] }),
  "defaults.trialPlan": text("defaults", "Trial plan", "The plan a new school tries first. Its trial length comes from the plan.", "plan-starter", { scope: "school-default", keywords: ["billing", "plan", "trial"] }),

  /* ── Languages & Translations ──────────────────────────────────────── */
  "languages.enabled": list("languages", "Languages", "The languages people can choose. English can't be turned off.", ["en", "ne"], z.string(), { options: LANGUAGES, keywords: ["nepali", "translation", "भाषा"] }),
  "languages.default": choice("languages", "Default language", "What a new person sees before choosing.", "en", LANGUAGES as { value: string; label: string }[], { scope: "school-default", keywords: ["nepali", "भाषा"] }),

  /* ── Security Rules ─────────────────────────────────────────────────── */
  "security.passwordMinLength": num("security", "Shortest password", "The fewest characters a password may have.", 8, 6, 32, { scope: "school-enforced", enforce: "min", unit: "characters", schoolRule: "password.minLength", sensitive: true, keywords: ["password", "length", "पासवर्ड"] }),
  "security.requireUppercase": flag("security", "Needs a capital letter", "Passwords must contain a capital letter.", true, { scope: "school-enforced", enforce: "on", schoolRule: "password.requireUppercase", sensitive: true, keywords: ["password"] }),
  "security.requireNumber": flag("security", "Needs a number", "Passwords must contain a number.", true, { scope: "school-enforced", enforce: "on", schoolRule: "password.requireNumber", sensitive: true, keywords: ["password"] }),
  "security.requireSymbol": flag("security", "Needs a symbol", "Passwords must contain a symbol such as ! or #.", false, { scope: "school-enforced", enforce: "on", schoolRule: "password.requireSymbol", sensitive: true, keywords: ["password"] }),
  "security.passwordExpiryDays": num("security", "Password expiry", "Ask for a new password after this many days. 0 = never.", 0, 0, 365, { scope: "school-enforced", unit: "days", sensitive: true, keywords: ["password", "expire"] }),
  "security.reuseCount": num("security", "Don't reuse recent passwords", "How many recent passwords can't be used again. 0 = no check.", 3, 0, 24, { scope: "school-enforced", enforce: "min", unit: "passwords", sensitive: true, keywords: ["password", "history"] }),
  "security.lockoutAttempts": num("security", "Wrong passwords before a lock", "After this many wrong tries the account locks for a while.", 5, 3, 10, { scope: "school-enforced", enforce: "max", unit: "tries", schoolRule: "lockoutAttempts", sensitive: true, keywords: ["lockout", "brute force"] }),
  "security.lockoutMinutes": num("security", "Lock length", "How long a locked account waits.", 15, 1, 1440, { scope: "school-enforced", enforce: "min", unit: "minutes", schoolRule: "lockoutMinutes", sensitive: true, keywords: ["lockout"] }),
  "security.consoleTimeout": num("security", "Console sign-out after inactivity", "The platform console signs people out after this many idle minutes.", 30, 5, 240, { consoleOnly: true, unit: "minutes", sensitive: true, keywords: ["session", "timeout", "idle"] }),
  "security.schoolTimeout": num("security", "School sign-out after inactivity (longest)", "Schools sign people out after at most this many idle minutes.", 60, 5, 480, { scope: "school-enforced", enforce: "max", unit: "minutes", schoolRule: "sessionTimeoutMinutes", sensitive: true, keywords: ["session", "timeout", "idle"] }),
  "security.twoStepPlatform": flag("security", "2-step for the platform team", "Everyone in the platform team signs in with a code. Always on.", true, { consoleOnly: true, readOnly: true, keywords: ["2fa", "otp"] }),
  "security.twoStepSchoolAdmins": flag("security", "2-step for School Admins", "School Admins must sign in with a code.", true, { scope: "school-enforced", enforce: "on", schoolRule: "twoStepRoles:school-admin", sensitive: true, keywords: ["2fa", "otp"] }),
  "security.twoStepPrincipals": flag("security", "2-step for Principals", "Principals must sign in with a code.", true, { scope: "school-enforced", enforce: "on", schoolRule: "twoStepRoles:principal", sensitive: true, keywords: ["2fa", "otp"] }),
  "security.twoStepAccountants": flag("security", "2-step for Accountants", "Accountants must sign in with a code.", true, { scope: "school-enforced", enforce: "on", schoolRule: "twoStepRoles:accountant", sensitive: true, keywords: ["2fa", "otp", "finance"] }),
  "security.otpExpiryMinutes": num("security", "Code expiry", "A sign-in or reset code stops working after this many minutes.", 5, 2, 30, { unit: "minutes", sensitive: true, keywords: ["otp", "code"] }),
  "security.otpAttempts": num("security", "Code attempts", "Wrong codes allowed before a new one must be sent.", 3, 3, 10, { unit: "tries", sensitive: true, keywords: ["otp", "code"] }),
  "security.consoleHours": define("json", "security", "Console sign-in hours", "Only allow the platform team to sign in between these times.", { enabled: false, from: "06:00", to: "22:00" }, z.object({ enabled: z.boolean(), from: z.string().regex(TIME), to: z.string().regex(TIME) }).refine((v) => !v.enabled || v.from !== v.to, "Choose a start and a different end."), { consoleOnly: true, sensitive: true, keywords: ["hours", "time"] }),
  "security.ipAllowlist": list("security", "Console IP allowlist", "Only these addresses can open the console. Empty = any address.", [], z.string().regex(/^(\d{1,3}\.){3}\d{1,3}(\/(\d|[12]\d|3[0-2]))?$/, "Use an address like 203.0.113.0/24."), { consoleOnly: true, sensitive: true, keywords: ["ip", "cidr", "firewall", "network"] }),
  "security.newDeviceAlerts": flag("security", "New device alerts", "Email people when their account signs in from a new device.", true, { scope: "school-default", keywords: ["alert", "device", "email"] }),

  /* ── Sign-in Methods ───────────────────────────────────────────────── */
  "signin.identifiers": define<IdentifierRules>("json", "sign-in", "Ways to sign in", "What each kind of person can type to sign in.", { platform: ["username", "email"], staff: ["username", "email", "phone"], students: ["username", "email"], parents: ["username", "phone", "email"] }, z.object({ platform: identifierList, staff: identifierList, students: identifierList, parents: identifierList }), { scope: "school-enforced", enforce: "lock", keywords: ["username", "email", "phone", "login"] }),
  "signin.otpChannels": list("sign-in", "Where codes are sent", "How sign-in and reset codes reach people.", ["sms", "email"], z.enum(["sms", "email"]) as unknown as z.ZodType<string>, { options: [{ value: "sms", label: "SMS" }, { value: "email", label: "Email" }], keywords: ["otp", "code"] }),
  "signin.google": flag("sign-in", "Sign in with Google (platform team)", "Let the platform team use their Google work account.", false, { consoleOnly: true, sensitive: true, keywords: ["google", "sso", "oauth"] }),
  "signin.googleClientId": secret("sign-in", "Google client ID", "From your Google Cloud project. Stored on the server; this is a placeholder.", { consoleOnly: true, keywords: ["google", "oauth"] }),
  "signin.magicLink": flag("sign-in", "Email sign-in links", "Let people sign in from a one-time link sent to their email.", false, { keywords: ["passwordless", "magic link"] }),
  "signin.firstLoginChange": flag("sign-in", "Change password on first sign-in", "New and reset accounts choose their own password before going on.", true, { scope: "school-enforced", enforce: "on", schoolRule: "requirePasswordChange", sensitive: true, keywords: ["first login", "temporary password"] }),
  "signin.studentUsernames": choice("sign-in", "Student usernames", "How a new school makes student usernames.", "name", [{ value: "name", label: "From the name (aarav.sharma)" }, { value: "admission", label: "Admission number (sun-2081-0042)" }], { scope: "school-default", schoolRule: "studentUsernameStyle", keywords: ["username", "format"] }),

  /* ── Platform Team & Roles ─────────────────────────────────────────── */
  "team.supportMode": choice("team", "Support sessions start as", "What a support person can do when they first open a school.", "read-only", [{ value: "read-only", label: "Read-only" }, { value: "full", label: "Full access (school approves)" }], { sensitive: true, keywords: ["support", "access"] }),
  "team.supportMaxHours": num("team", "Longest support session", "A support session ends by itself after this many hours.", 4, 1, 24, { unit: "hours", sensitive: true, keywords: ["support", "session"] }),
  "team.supportReason": flag("team", "Ask for a reason", "Support must say why before opening a school.", true, { sensitive: true, keywords: ["support", "reason"] }),
  "team.supportApproval": flag("team", "School approves full access", "Full access waits for the School Admin to approve it.", true, { sensitive: true, keywords: ["support", "approval"] }),

  /* ── Email ─────────────────────────────────────────────────────────── */
  "email.provider": choice("email", "How email is sent", "Your own mail server, or a sending service.", "smtp", [{ value: "smtp", label: "Mail server (SMTP)" }, { value: "service", label: "Sending service (placeholder)" }], { keywords: ["smtp", "provider"] }),
  "email.host": text("email", "Server address", "The mail server's address.", "smtp.mail.schoolos.com.np", { keywords: ["smtp", "host"] }),
  "email.port": num("email", "Port", "Usually 587 (secure) or 465.", 587, 1, 65535, { keywords: ["smtp"] }),
  "email.username": text("email", "Username", "The account the server signs in with.", "no-reply@schoolos.com.np", { keywords: ["smtp", "login"] }),
  "email.password": secret("email", "Password", "Stored on the server; this is a placeholder.", { keywords: ["smtp"] }),
  "email.fromAddress": define("string", "email", "From address", "The address emails come from.", "no-reply@schoolos.com.np", email, { keywords: ["sender", "from"] }),
  "email.replyTo": define("string", "email", "Reply-to address", "Where replies go.", "support@schoolos.com.np", email, { keywords: ["reply"] }),
  "email.schoolSenders": flag("email", "Schools may send from their own address", "A school can send from its own domain once that domain is verified.", false, { keywords: ["custom sender", "domain"] }),

  /* ── SMS ───────────────────────────────────────────────────────────── */
  "sms.provider": choice("sms", "Main gateway", "The SMS gateway every school uses.", "gateway-a", [{ value: "gateway-a", label: "Gateway A (placeholder)" }, { value: "gateway-b", label: "Gateway B (placeholder)" }], { keywords: ["provider", "gateway"] }),
  "sms.apiKey": secret("sms", "Gateway API key", "Stored on the server; this is a placeholder.", { keywords: ["token", "gateway"] }),
  "sms.baseUrl": define("string", "sms", "Gateway address", "The gateway's API address.", "https://api.gateway-a.example/v2", url, { keywords: ["url", "api"] }),
  "sms.senderId": text("sms", "Default sender ID", "The name on an SMS when a school has no approved sender ID of its own.", "SCHOOLOS", { keywords: ["sender id", "mask"] }, z.string().regex(/^[A-Za-z0-9_]{3,11}$/, "Use 3–11 letters or digits, without spaces.")),
  "sms.costPerSms": num("sms", "Cost per SMS", "What one SMS (one 160-character part) costs a school, in paisa. Charged on new sends.", 60, 1, 1000, { unit: "paisa", sensitive: true, keywords: ["price", "credit", "rate"] }),
  "sms.lowCredit": num("sms", "Low-credit warning", "A new school is warned when its credits fall below this.", 500, 0, 100000, { scope: "school-default", schoolKey: "messaging.lowCreditThreshold", unit: "credits", keywords: ["balance", "alert"] }),
  "sms.fallbackProvider": choice("sms", "Backup gateway", "Used when the main gateway fails.", "none", [{ value: "none", label: "None" }, { value: "gateway-a", label: "Gateway A (placeholder)" }, { value: "gateway-b", label: "Gateway B (placeholder)" }], { keywords: ["failover", "backup"] }),
  "sms.failover": flag("sms", "Switch to the backup automatically", "If the main gateway fails, messages go through the backup.", false, { keywords: ["failover"] }),

  /* ── Push ──────────────────────────────────────────────────────────── */
  "push.enabled": flag("push", "App notifications", "Send notifications to the parent and teacher apps (when the apps launch).", false, { keywords: ["mobile", "app"] }),
  "push.androidKey": secret("push", "Android key", "From the push service; a placeholder until the apps launch.", { keywords: ["fcm", "firebase"] }),
  "push.iosKey": secret("push", "iPhone key", "From Apple's push service; a placeholder until the apps launch.", { keywords: ["apns", "apple"] }),
  "push.quietFrom": define("time", "push", "Quiet from", "App notifications wait from this time…", "21:00", z.string().regex(TIME, "Choose a time."), { keywords: ["quiet hours"] }),
  "push.quietTo": define("time", "push", "Quiet until", "…until this time, unless urgent.", "07:00", z.string().regex(TIME, "Choose a time."), { keywords: ["quiet hours"] }),

  /* ── AI ────────────────────────────────────────────────────────────── */
  "ai.enabled": flag("ai", "AI features", "Turn off to stop every ✨ feature in every school at once.", true, { sensitive: true, keywords: ["kill switch", "assistant", "disable"] }),
  "ai.provider": text("ai", "Provider", "Who runs the AI model. Calls are made by the server only.", "Placeholder provider", { keywords: ["model", "vendor"] }),
  "ai.model": text("ai", "Model", "The model name the server uses.", "general-large", { keywords: ["model"] }),
  "ai.apiKey": secret("ai", "API key", "Stored on the server; this is a placeholder.", { keywords: ["token"] }),
  "ai.region": text("ai", "Region", "Where requests are processed.", "Asia (Singapore)", { keywords: ["data", "location"] }),
  "ai.features": define<AiFeatures>("json", "ai", "AI features", "Which AI features are on, for which plans, and how many requests a school may make.", DEFAULT_AI_FEATURES, z.record(z.object({ enabled: z.boolean(), plans: z.array(z.string()), monthlyLimit: z.number().int().min(0) })) as unknown as z.ZodType<AiFeatures>, { keywords: ["features", "limits", "plans"] }),
  "ai.neverSendContacts": flag("ai", "Never send phone numbers or addresses", "Contact details are removed before anything reaches the AI. Always on.", true, { readOnly: true, keywords: ["privacy", "pii"] }),
  "ai.anonymiseNames": flag("ai", "Hide student names in prompts", "Names are replaced with initials before a request is sent.", false, { keywords: ["privacy", "anonymise"] }),
  "ai.schoolsCanTurnOff": flag("ai", "Schools may turn AI off", "A school can switch off AI for itself in its own settings.", true, { scope: "school-default", keywords: ["opt out"] }),
  "ai.suggestionsOnly": flag("ai", "AI output is only a suggestion", "Nothing the AI writes is saved until a person accepts it. Always on.", true, { readOnly: true, keywords: ["review"] }),
  "ai.logRetentionDays": num("ai", "Keep AI request logs for", "Days before AI request logs are deleted.", 90, 7, 730, { unit: "days", keywords: ["retention", "logs"] }),

  /* ── Limits & Quotas ───────────────────────────────────────────────── */
  "limits.imageMb": num("limits", "Largest picture", "The biggest photo or picture anyone can upload.", 5, 1, 50, { unit: "MB", keywords: ["upload", "photo", "size"] }),
  "limits.documentMb": num("limits", "Largest document", "The biggest PDF or document.", 10, 1, 100, { unit: "MB", keywords: ["upload", "pdf", "size"] }),
  "limits.importMb": num("limits", "Largest import file", "The biggest spreadsheet for imports.", 10, 1, 100, { unit: "MB", keywords: ["upload", "excel", "csv"] }),
  "limits.allowedTypes": list("limits", "Allowed file types", "Uploads of any other type are refused.", [".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg", ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".csv", ".txt", ".json"], z.string().regex(/^\.[a-z0-9]{1,8}$/, "Use an extension like .pdf."), { keywords: ["extension", "upload"] }),
  "limits.storageWarnPercent": num("limits", "Warn at storage use", "Schools are warned when they reach this share of their storage.", 80, 50, 99, { unit: "%", keywords: ["storage", "quota"] }),
  "limits.storageFull": choice("limits", "When storage is full", "What happens at 100% of a school's storage.", "block", [{ value: "block", label: "Block new uploads" }, { value: "overage", label: "Allow, and bill extra storage" }], { keywords: ["storage", "overage", "billing"] }),
  "limits.signinPerMinute": num("limits", "Sign-in attempts per minute", "Per address. The server enforces this.", 10, 3, 100, { unit: "attempts", keywords: ["rate limit", "brute force"] }),
  "limits.apiPerMinute": num("limits", "API requests per minute", "Per key. The server enforces this.", 120, 10, 10000, { unit: "requests", keywords: ["rate limit", "api"] }),
  "limits.exportRows": num("limits", "Rows per export", "The most rows one export can hold.", 50000, 1000, 1000000, { unit: "rows", keywords: ["export", "excel"] }),
  "limits.exportsPerDay": num("limits", "Exports per school per day", "Stops runaway exports.", 50, 1, 1000, { unit: "exports", keywords: ["export"] }),
  "limits.smsDailyCap": num("limits", "SMS per school per day", "A safety cap on SMS credits a school can use in one day.", 5000, 100, 100000, { unit: "credits", keywords: ["sms", "cap", "safety"] }),
  "limits.bulkMaxRecipients": num("limits", "Recipients in one send", "The most people one message can go to.", 3000, 50, 50000, { unit: "people", keywords: ["bulk", "message", "cap"] }),

  /* ── Data, Privacy & Backups ───────────────────────────────────────── */
  "data.backupTime": define("time", "data", "Daily backup time", "Every school is backed up at this time.", "02:00", z.string().regex(TIME, "Choose a time."), { keywords: ["backup", "schedule"] }),
  "data.keepDaily": num("data", "Keep daily backups", "How many daily backups are kept.", 7, 1, 60, { unit: "days", keywords: ["backup", "retention"] }),
  "data.keepWeekly": num("data", "Keep weekly backups", "How many weekly backups are kept.", 4, 0, 52, { unit: "weeks", keywords: ["backup", "retention"] }),
  "data.keepMonthly": num("data", "Keep monthly backups", "How many monthly backups are kept.", 12, 0, 120, { unit: "months", keywords: ["backup", "retention"] }),
  "data.restoreBy": choice("data", "Who can restore", "Who may restore a school from a platform backup.", "super-admin", [{ value: "super-admin", label: "Super Admins" }, { value: "super-admin-support", label: "Super Admins and Support" }], { sensitive: true, keywords: ["restore"] }),
  "data.restoreApproval": flag("data", "School restores need platform approval", "A school restoring its own backup waits for the platform to approve.", true, { sensitive: true, keywords: ["restore", "approval"] }),
  "data.auditYears": num("data", "Keep the audit log at least", "Schools may keep it longer, never shorter.", 1, 1, 10, { scope: "school-enforced", enforce: "min", unit: "years", keywords: ["retention", "audit"] }),
  "data.financeYears": num("data", "Keep finance records at least", "The law asks for at least 5 years. Schools may keep them longer.", 5, 5, 20, { scope: "school-enforced", enforce: "min", unit: "years", keywords: ["retention", "finance", "receipts"] }),
  "data.deletedSchoolDays": num("data", "Keep a deleted school's data for", "Days before a deleted school is erased for good.", 90, 30, 365, { unit: "days", sensitive: true, keywords: ["delete", "purge"] }),
  "data.loginHistoryDays": num("data", "Keep sign-in history for", "A new school's default.", 180, 30, 3650, { scope: "school-default", unit: "days", keywords: ["login", "retention"] }),
  "data.messagesDays": num("data", "Keep messages for", "A new school's default.", 365, 30, 3650, { scope: "school-default", unit: "days", keywords: ["messages", "retention"] }),
  "data.processingSummary": text("data", "What data is stored", "Shown to schools on the privacy page.", "Student, parent and staff records, attendance, exams, fees and messages that the school enters. Used only to run the school's account.", { keywords: ["privacy", "gdpr"] }, z.string().max(2000, "Keep it under 2,000 characters.")),
  "data.residency": text("data", "Where data is hosted", "Shown on the legal pages and to schools.", "Hosted in Nepal (Kathmandu), with encrypted backups in a second region.", { keywords: ["residency", "hosting", "location"] }, z.string().max(300, "Keep it under 300 characters.")),
  "data.consentText": text("data", "Consent text", "What parents agree to when they first sign in. Each change is kept in Change History.", "I agree that the school may store my child's records in SchoolOS to run their education.", { keywords: ["consent", "privacy"] }, z.string().max(1000, "Keep it under 1,000 characters.")),

  /* ── Maintenance ───────────────────────────────────────────────────── */
  "maintenance.window": define<MaintenanceWindow>("json", "maintenance", "Maintenance window", "Close the app for all or some schools while you work.", DEFAULT_MAINTENANCE, z.object({ enabled: z.boolean(), scope: z.enum(["all", "selected"]), schoolIds: z.array(z.string()), message: z.string().trim().min(5, "Write a short message.").max(200, "Keep it under 200 characters."), from: z.string(), until: z.string(), roles: z.array(z.string()), notifyBefore: z.boolean() }).refine((w) => w.scope === "all" || w.schoolIds.length > 0, "Choose at least one school.").refine((w) => !w.from || !w.until || w.until > w.from, "The end must be after the start.") as unknown as z.ZodType<MaintenanceWindow>, { sensitive: true, keywords: ["downtime", "offline"] }),

  /* ── Integrations ──────────────────────────────────────────────────── */
  "integrations.mapsKey": secret("integrations", "Maps key", "For bus routes and addresses. A placeholder in mock mode.", { keywords: ["google maps", "location"] }),
  "integrations.calendarSync": flag("integrations", "Calendar sync", "Let schools offer a calendar link for Google and Outlook.", true, { keywords: ["ics", "google calendar"] }),
};

export type PlatformKey = keyof typeof PLATFORM_SETTINGS;
export type PlatformValue<K extends PlatformKey> = (typeof PLATFORM_SETTINGS)[K] extends PlatformSettingDef<infer T> ? T : never;
export type PlatformValues = { [K in PlatformKey]: PlatformValue<K> };

export const PLATFORM_KEYS = Object.keys(PLATFORM_SETTINGS) as PlatformKey[];

export const isPlatformKey = (key: string): key is PlatformKey => Object.prototype.hasOwnProperty.call(PLATFORM_SETTINGS, key);

export const platformDef = <K extends PlatformKey>(key: K) => PLATFORM_SETTINGS[key] as unknown as PlatformSettingDef<PlatformValue<K>>;

export const platformSectionKeys = (section: PlatformSectionId) => PLATFORM_KEYS.filter((k) => PLATFORM_SETTINGS[k].section === section);

export const PLATFORM_DEFAULTS = Object.fromEntries(PLATFORM_KEYS.map((k) => [k, structuredClone(PLATFORM_SETTINGS[k].default)])) as PlatformValues;

/** A value fit to store, or the reason it isn't. */
export function validatePlatform(key: PlatformKey, value: unknown): string | null {
  const parsed = platformDef(key).schema.safeParse(value);
  return parsed.success ? null : (parsed.error.issues[0]?.message ?? "Check this value.");
}

export const SCOPE_LABEL: Record<PlatformScope, string> = {
  "platform-only": "Platform only",
  "school-default": "Default for schools",
  "school-enforced": "Enforced on schools",
  "per-plan": "Per plan",
  "per-school": "Per school",
};

/** "Applies to" in plain words. */
export function appliesTo(def: PlatformSettingDef): string {
  if (def.consoleOnly) return "Platform console";
  if (def.scope === "platform-only") return "Every school";
  if (def.scope === "school-default") return "New schools";
  if (def.scope === "school-enforced") return def.enforce && def.enforce !== "lock" ? "All schools · can be stricter" : "All schools · locked";
  return def.scope === "per-plan" ? "Chosen plans" : "Chosen schools";
}

/** A value in plain words. */
export function formatPlatformValue(key: PlatformKey | string, value: unknown): string {
  const def = isPlatformKey(key) ? (platformDef(key) as PlatformSettingDef) : null;
  if (value === undefined || value === null || value === "") return def?.type === "image" ? "Standard" : "Not set";
  if (def?.type === "secret") return "••••••••";
  if (def?.type === "image") return "Custom picture";
  if (typeof value === "boolean") return value ? "On" : "Off";
  if (key === "sms.costPerSms" && typeof value === "number") return `Rs ${(value / 100).toFixed(2)}`;
  if (typeof value === "number") return def?.unit ? `${value} ${value === 1 ? def.unit.replace(/s$/, "") : def.unit}` : String(value);
  if (Array.isArray(value)) {
    if (!value.length) return "None";
    const names = value.map((v) => def?.options?.find((o) => o.value === v)?.label ?? String(v));
    return names.join(", ");
  }
  if (typeof value === "string") return def?.options?.find((o) => o.value === value)?.label ?? value;
  if (key === "security.consoleHours") {
    const h = value as { enabled: boolean; from: string; to: string };
    return h.enabled ? `${h.from} – ${h.to}` : "Any time";
  }
  if (key === "ai.features") {
    const f = value as AiFeatures;
    const on = AI_FEATURES.filter((x) => f[x.id]?.enabled);
    return `${on.length} of ${AI_FEATURES.length} on`;
  }
  if (key === "maintenance.window") {
    const w = value as MaintenanceWindow;
    if (!w.enabled) return "Off";
    const who = w.scope === "all" ? "all schools" : `${w.schoolIds.length} ${w.schoolIds.length === 1 ? "school" : "schools"}`;
    return `On for ${who}${w.from ? ` from ${w.from.replace("T", " ")}` : ""}${w.until ? ` until ${w.until.replace("T", " ")}` : ""}`;
  }
  if (key === "signin.identifiers") {
    const rules = value as IdentifierRules;
    return USER_TYPES.map((t) => `${t.label}: ${rules[t.value].join(", ")}`).join(" · ");
  }
  return JSON.stringify(value);
}
