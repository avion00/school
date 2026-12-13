/**
 * The registry of every setting: what it is called, what it does, its default,
 * how it is checked and who may override it. Search, validation, resolution,
 * confirm dialogs, Change History and the forms all read it from here.
 */
import { z } from "zod";

import type {
  AcademicYearSetting,
  BackupRecord,
  ConsentRecord,
  DeletionRequest,
  FeatureFlag,
  IntegrationSetting,
  LetterheadFields,
  MessageType,
  NotificationMatrix,
  NotifyChannel,
  PersonalKey,
  RetentionRules,
  RolloverProgress,
  SchoolShift,
  SettingLevel,
  SettingsSectionId,
  SettingType,
  SignatureSlot,
  StatusColors,
  WidgetPref,
} from "@/types/settings";

export interface SettingOption {
  value: string;
  label: string;
}

export interface SettingDef<T = unknown> {
  section: SettingsSectionId;
  /** Plain-language name. */
  label: string;
  /** One line: what changing it does. */
  help: string;
  type: SettingType;
  default: T;
  schema: z.ZodType<T>;
  /** Where a value may be stored. */
  levels: readonly SettingLevel[];
  options?: readonly SettingOption[];
  /** Saving asks for a 2-step code. */
  sensitive?: boolean;
  /** Where the change shows up, for confirm dialogs. */
  affects?: readonly string[];
  /** Extra search words, including Nepali ones. */
  keywords?: readonly string[];
  /** Saving shows the changes and asks first. */
  requiresConfirm?: boolean;
  /** A person may override it only when their role is allowed this. */
  personal?: PersonalKey;
  /** Stored for the app's own use: no row, not searchable. */
  hidden?: boolean;
}

type Extra<T> = Partial<Omit<SettingDef<T>, "section" | "label" | "help" | "default" | "schema" | "type">>;

const define = <T>(type: SettingType, section: SettingsSectionId, label: string, help: string, value: T, schema: z.ZodType<T>, extra: Extra<T> = {}): SettingDef<T> => ({
  type,
  section,
  label,
  help,
  default: value,
  schema,
  levels: ["school"],
  ...extra,
});

const text = (section: SettingsSectionId, label: string, help: string, value = "", schema: z.ZodType<string> = z.string().max(200, "Keep it under 200 characters."), extra: Extra<string> = {}) =>
  define("string", section, label, help, value, schema, extra);

const choice = <T extends string>(section: SettingsSectionId, label: string, help: string, value: T, options: readonly { value: T; label: string }[], extra: Extra<T> = {}) =>
  define("enum", section, label, help, value, z.enum(options.map((o) => o.value) as [T, ...T[]], { errorMap: () => ({ message: `Choose one of the ${label.toLowerCase()} options.` }) }) as unknown as z.ZodType<T>, { options, ...extra });

const flag = (section: SettingsSectionId, label: string, help: string, value: boolean, extra: Extra<boolean> = {}) => define("boolean", section, label, help, value, z.boolean(), extra);

const num = (section: SettingsSectionId, label: string, help: string, value: number, min: number, max: number, extra: Extra<number> = {}) =>
  define("number", section, label, help, value, z.number({ invalid_type_error: "Enter a number." }).int("Enter a whole number.").min(min, `Use ${min} or more.`).max(max, `Use ${max} or less.`), extra);

const time = (section: SettingsSectionId, label: string, help: string, value: string, extra: Extra<string> = {}) =>
  define("time", section, label, help, value, z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time."), extra);

export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const color = (section: SettingsSectionId, label: string, help: string, value: string, extra: Extra<string> = {}) =>
  // Colours and the font are the school's (or a role's); people choose mode, size and density.
  define("color", section, label, help, value, z.string().regex(HEX_COLOR, "Use a colour like #1e6b45."), extra);

const imageSchema = z
  .string()
  .refine((v) => /^(data:image\/|https?:\/\/|blob:)/.test(v), "Choose a picture file.")
  .nullable();
const image = (section: SettingsSectionId, label: string, help: string, extra: Extra<string | null> = {}) => define<string | null>("image", section, label, help, null, imageSchema, extra);

const json = <T>(section: SettingsSectionId, label: string, help: string, value: T, schema: z.ZodType<T>, extra: Extra<T> = {}) => define("json", section, label, help, value, schema, extra);

/** A row that does something rather than storing a value (so search can find it). */
const action = (section: SettingsSectionId, label: string, help: string, keywords: string[], extra: Extra<null> = {}) =>
  define<null>("action", section, label, help, null, z.null(), { keywords, levels: [], ...extra });

const email = z.union([z.literal(""), z.string().email("Enter an email like name@school.edu.np.")]);
// Mobiles (98…), landlines with a leading 0 (01-5540123), or either after +977 (+977 1-5540123).
export const PHONE = /^(?:\+977[- ]?(?:9[678]\d{8}|0?\d{1,2}[- ]?\d{6,7})|9[678]\d{8}|0\d{1,2}[- ]?\d{6,7})$/;
const phone = z.union([z.literal(""), z.string().regex(PHONE, "Enter a phone like 9841000111 or 01-5540123.")]);
const url = z.union([z.literal(""), z.string().regex(/^(https?:\/\/)?[\w-]+(\.[\w-]+)+([/?#].*)?$/, "Enter a web address like www.school.edu.np.")]);
const channels = z.array(z.enum(["app", "sms", "email"]));

const NAME_AFFECTS = ["Sidebar and sign-in page", "Receipts, invoices and report cards", "Certificates, ID cards and admit cards", "Printed reports", "Messages to parents"] as const;
const PRINT_AFFECTS = ["Receipts and invoices", "Report cards and certificates", "Printed reports and ID cards"] as const;
const FORMAT_AFFECTS = ["Every date, amount and number on screen", "Reports, receipts and exports", "SMS and app messages"] as const;
const THEME_AFFECTS = ["Every screen, for everyone who has not chosen their own"] as const;

const school = (label: string, help: string, schema?: z.ZodType<string>, extra: Extra<string> = {}) =>
  text("school-profile", label, help, "", schema, { requiresConfirm: true, affects: PRINT_AFFECTS, ...extra });

const regional = { sensitive: true, requiresConfirm: true, affects: FORMAT_AFFECTS };
const theme = { requiresConfirm: true, affects: THEME_AFFECTS };
const academic = { sensitive: true, requiresConfirm: true, affects: ["Default year and term in Attendance, Exams, Finance, Reports and Timetable"] };

export const PROVINCES = ["Koshi", "Madhesh", "Bagmati", "Gandaki", "Lumbini", "Karnali", "Sudurpashchim"] as const;

export const ALL_PERSONAL: PersonalKey[] = ["language", "calendar", "mode", "fontSize", "density", "homePage", "quietHours"];

export const ALL_FEATURES: FeatureFlag[] = [
  "parent.fees",
  "parent.payOnline",
  "parent.results",
  "parent.messageTeachers",
  "parent.applyLeave",
  "parent.attendance",
  "parent.timetable",
  "student.timetable",
  "student.results",
  "student.homework",
  "student.notices",
  "student.attendance",
  "student.messages",
  "student.requests",
  "student.fees",
  "student.aiHelper",
  "student.quizzes",
  "student.onlineClasses",
  "student.leave",
];

export const DEFAULT_LETTERHEAD_FIELDS: LetterheadFields = { nameNe: false, motto: false, address: true, phone: true, email: true, website: false, registrationNo: false, panNo: false };

export const DEFAULT_CHANNELS: Record<MessageType, NotifyChannel[]> = { alert: ["app", "sms"], notice: ["app"], message: ["app"], reminder: ["app", "sms"] };

export const DEFAULT_RETENTION: RetentionRules = { deletedRecordsDays: 90, loginHistoryDays: 180, messagesDays: 365, auditMinDays: 365 };

const integration = z.object({
  enabled: z.boolean(),
  fields: z.record(z.string()),
  secrets: z.record(z.object({ set: z.boolean(), updatedAt: z.string().nullable() })),
  mode: z.enum(["test", "live"]),
  status: z.enum(["connected", "failed", "untested", "off"]),
  message: z.string().nullable(),
  lastTestedAt: z.string().nullable(),
  lastUsedAt: z.string().nullable(),
});

const OFF: IntegrationSetting = { enabled: false, fields: {}, secrets: {}, mode: "test", status: "off", message: null, lastTestedAt: null, lastUsedAt: null };

const gateway = (label: string, help: string, keywords: string[]) =>
  json<IntegrationSetting>("integrations", label, help, OFF, integration, { sensitive: true, keywords });

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.");

export const SETTINGS = {
  /* ── My Profile ──────────────────────────────────────────────────── */
  "profile.fullName": text("profile", "Full name", "Shown on your account, approvals and printed documents.", "", undefined, { levels: ["user"], keywords: ["name", "naam"] }),
  "profile.displayName": text("profile", "Display name", "The short name shown in the app.", "", undefined, { levels: ["user"], keywords: ["nickname"] }),
  "profile.phone": text("profile", "Phone", "Used to contact you and for sign-in codes by SMS.", "", phone, { levels: ["user"], keywords: ["mobile", "phone", "फोन"] }),
  "profile.email": text("profile", "Email", "Where account messages are sent.", "", email, { levels: ["user"], keywords: ["mail", "इमेल"] }),
  "profile.designation": text("profile", "Designation", "Your post, printed under your signature.", "", undefined, { levels: ["user"], keywords: ["title", "post", "पद"] }),
  "profile.photo": image("profile", "Photo", "Your picture in the app.", { levels: ["user"], keywords: ["photo", "picture", "avatar", "फोटो"] }),
  "profile.signature": image("profile", "Signature", "Printed on certificates and report cards you sign.", { levels: ["user"], keywords: ["sign", "दस्तखत"] }),

  /* ── Password & Security ─────────────────────────────────────────── */
  "security.twoStepSetup": json<{ method: "app" | "sms"; enabledAt: string } | null>("security", "Two-step method", "How you receive the second code.", null, z.object({ method: z.enum(["app", "sms"]), enabledAt: z.string() }).nullable(), { levels: ["user"], hidden: true }),
  "security.passwordChangedAt": text("security", "Password changed", "When you last set a new password.", "", undefined, { levels: ["user"], hidden: true }),
  "security.password": action("security", "Change password", "Set a new password for signing in.", ["password", "passcode", "पासवर्ड"]),
  "security.twoStep": action("security", "Two-step sign-in", "Ask for a code as well as your password.", ["2fa", "otp", "authenticator", "recovery codes", "password"]),
  "security.sessions": action("security", "My devices and sessions", "See where you are signed in and sign out.", ["logout", "sign out", "devices"]),
  "security.signins": action("security", "Recent sign-ins", "The last times your account was used.", ["history", "login"]),

  /* ── My Notifications ────────────────────────────────────────────── */
  "notifications.matrix": json<NotificationMatrix>("notifications", "What reaches you", "Which messages you get by app, SMS and email.", {}, z.record(channels), { levels: ["role", "user"], keywords: ["alerts", "sms", "email", "सूचना"] }),
  "notifications.contactId": text("notifications", "Message address", "Which contact your notification choices apply to.", "", undefined, { levels: ["user"], hidden: true }),
  "notifications.quietEnabled": flag("notifications", "Personal quiet hours", "Hold messages to you during these hours.", false, { levels: ["school", "role", "user"], personal: "quietHours", keywords: ["do not disturb", "night"] }),
  "notifications.quietFrom": time("notifications", "Quiet from", "Messages to you wait from this time.", "21:00", { levels: ["school", "role", "user"], personal: "quietHours" }),
  "notifications.quietTo": time("notifications", "Quiet until", "Held messages are sent at this time.", "07:00", { levels: ["school", "role", "user"], personal: "quietHours" }),

  "notifications.muted": json<string[]>("notifications", "Muted kinds", "Kinds of notification you have switched off.", [], z.array(z.string()), { levels: ["user"], keywords: ["mute", "silence", "notifications"] }),
  "notifications.digest": choice("notifications", "Daily digest", "Collect low-priority updates into one summary a day.", "off", [{ value: "off", label: "As they happen" }, { value: "daily", label: "Once a day" }], { levels: ["school", "user"], keywords: ["digest", "summary", "batch"] }),
  "notifications.digestTime": time("notifications", "Digest time", "When the daily summary arrives.", "18:00", { levels: ["school", "user"], keywords: ["digest"] }),

  /* ── Setup ───────────────────────────────────────────────────────── */
  "setup.live": flag("setup", "School is live", "Marks the school as in daily use.", false, { keywords: ["go live", "launch"] }),
  "setup.regionalConfirmed": flag("setup", "Regional settings confirmed", "You have checked the calendar, formats and language.", false, { hidden: true }),

  /* ── School Profile & Branding ───────────────────────────────────── */
  "school.name": text("school-profile", "School name", "The official name on every screen and printout.", "My School", z.string().trim().min(2, "Enter the school name.").max(80, "Keep it under 80 characters."), { requiresConfirm: true, affects: NAME_AFFECTS, keywords: ["name", "विद्यालय", "naam"] }),
  "school.nameNe": school("School name in Nepali", "Printed with the English name when you switch it on in the letterhead.", undefined, { keywords: ["नेपाली", "nepali name"] }),
  "school.shortName": school("Short name", "Used where space is tight, such as SMS signatures.", z.string().max(30, "Keep it under 30 characters.")),
  "school.motto": school("Motto", "Shown under the name on report cards and the sidebar.", undefined, { keywords: ["slogan", "tagline"] }),
  "school.code": school("School code", "The government school code.", undefined, { keywords: ["iemis"] }),
  "school.registrationNo": school("Registration number", "Printed on official documents when switched on.", undefined, { keywords: ["registration", "darta", "दर्ता"] }),
  "school.panNo": school("PAN / VAT number", "Printed on receipts and invoices when switched on.", z.union([z.literal(""), z.string().regex(/^\d{9}$/, "A PAN has 9 digits.")]), { keywords: ["pan", "vat", "tax"] }),
  "school.establishedYear": school("Established year", "The year the school opened.", z.union([z.literal(""), z.string().regex(/^(19|20)\d{2}$/, "Enter a year like 2061.")])),
  "school.type": choice("school-profile", "School type", "How the school is run.", "private", [{ value: "private", label: "Private" }, { value: "community", label: "Community" }, { value: "institutional", label: "Institutional (trust)" }]),
  "school.level": choice("school-profile", "Highest level", "The highest level taught here.", "secondary", [{ value: "pre-primary", label: "Pre-primary" }, { value: "basic", label: "Basic (1–8)" }, { value: "secondary", label: "Secondary (up to 10)" }, { value: "higher-secondary", label: "Higher secondary (up to 12)" }]),
  "school.province": choice("school-profile", "Province", "Part of the printed address.", "Bagmati", PROVINCES.map((p) => ({ value: p, label: p })), { keywords: ["pradesh", "प्रदेश"] }),
  "school.district": school("District", "Part of the printed address.", undefined, { keywords: ["jilla", "जिल्ला", "address"] }),
  "school.municipality": school("Municipality", "Part of the printed address.", undefined, { keywords: ["palika", "address"] }),
  "school.ward": school("Ward", "Ward number in the printed address.", z.union([z.literal(""), z.string().regex(/^\d{1,2}$/, "Enter a ward number.")])),
  "school.street": school("Street / tole", "First line of the printed address.", undefined, { keywords: ["address", "ठेगाना", "tole"] }),
  "school.mapLink": school("Map link", "A link parents can open for directions.", url),
  "school.phone": school("Phone", "Main office number on printouts.", phone, { keywords: ["contact", "फोन"] }),
  "school.altPhone": school("Second phone", "Another office number.", phone),
  "school.email": school("Email", "Office email on printouts.", email, { keywords: ["contact"] }),
  "school.website": school("Website", "Shown on ID cards and documents.", url),
  "school.facebook": school("Facebook page", "Link to the school's page.", url),
  "school.youtube": school("YouTube channel", "Link to the school's channel.", url),
  "school.principalName": school("Principal's name", "Printed under the principal's signature.", undefined, { keywords: ["head teacher", "प्रधानाध्यापक"] }),
  "school.principalSignature": image("school-profile", "Principal's signature", "Printed on report cards and certificates.", { requiresConfirm: true, affects: PRINT_AFFECTS, keywords: ["sign"] }),
  "school.stamp": image("school-profile", "School stamp", "Printed on certificates.", { requiresConfirm: true, affects: PRINT_AFFECTS, keywords: ["seal", "छाप"] }),
  "school.logo": image("school-profile", "Logo", "Shown in the sidebar, the sign-in page and on every printout.", { requiresConfirm: true, affects: NAME_AFFECTS, keywords: ["logo", "emblem", "brand", "लोगो"] }),
  "school.logoDark": image("school-profile", "Logo for dark mode", "Used on dark backgrounds.", { keywords: ["logo"] }),
  "school.favicon": image("school-profile", "Browser icon", "The small icon on the browser tab.", { keywords: ["favicon", "logo"] }),
  "letterhead.layout": choice("school-profile", "Letterhead layout", "Where the logo sits at the top of printed documents.", "logo-left", [{ value: "logo-left", label: "Logo left" }, { value: "logo-centre", label: "Logo centred" }], { requiresConfirm: true, affects: PRINT_AFFECTS, keywords: ["header", "print"] }),
  "letterhead.fields": json<LetterheadFields>("school-profile", "Letterhead details", "Which school details print in the header.", DEFAULT_LETTERHEAD_FIELDS, z.object({ nameNe: z.boolean(), motto: z.boolean(), address: z.boolean(), phone: z.boolean(), email: z.boolean(), website: z.boolean(), registrationNo: z.boolean(), panNo: z.boolean() }), { requiresConfirm: true, affects: PRINT_AFFECTS, keywords: ["header"] }),
  "letterhead.footer": school("Footer text", "A line at the foot of printed documents.", z.string().max(160, "Keep it under 160 characters."), { keywords: ["footer", "print"] }),
  "letterhead.signatures": json<SignatureSlot[]>("school-profile", "Signature lines", "Who signs printed documents.", [{ role: "Principal", name: "" }], z.array(z.object({ role: z.string().min(1, "Name the signature line."), name: z.string() })).max(6, "Use up to 6 signature lines."), { requiresConfirm: true, affects: PRINT_AFFECTS }),

  /* ── Academic year & structure ───────────────────────────────────── */
  "academic.years": json<AcademicYearSetting[]>(
    "academic",
    "Academic years and terms",
    "Sets the year and terms every module uses by default.",
    [],
    z.array(z.object({ id: z.string(), name: z.string().min(1, "Name the year."), start: isoDate, end: isoDate, status: z.enum(["current", "next", "archived"]), terms: z.array(z.object({ id: z.string(), name: z.string().min(1, "Name the term."), start: isoDate, end: isoDate })) })),
    { ...academic, keywords: ["session", "term", "शैक्षिक सत्र", "year"] },
  ),
  "academic.shifts": json<SchoolShift[]>("academic", "Shifts", "Morning and day shifts and the classes in each.", [], z.array(z.object({ id: z.string(), name: z.string().min(1, "Name the shift."), from: z.string(), to: z.string(), classes: z.string() })), { ...academic, keywords: ["morning", "day shift"] }),
  "academic.rollover": json<RolloverProgress>("academic", "New year rollover", "Prepares the next academic year step by step.", {}, z.record(z.object({ done: z.array(z.enum(["year", "structure", "promotions", "fees", "timetable", "archive"])), finishedAt: z.string().nullable() })), { sensitive: true, keywords: ["promotion", "new year", "rollover"] }),

  /* ── Regional & Language ─────────────────────────────────────────── */
  "regional.calendar": choice("regional", "Calendar", "Show dates in AD, Bikram Sambat or both.", "ad", [{ value: "ad", label: "AD (English)" }, { value: "bs", label: "BS (Nepali)" }, { value: "both", label: "Both" }], { ...regional, levels: ["school", "role", "user"], personal: "calendar", keywords: ["bs", "bikram sambat", "nepali date", "miti", "मिति", "पात्रो"] }),
  "regional.dateFormat": choice("regional", "Date format", "How a date is written.", "d-mmm-yyyy", [{ value: "d-mmm-yyyy", label: "27 Nov 2025" }, { value: "mmm-d-yyyy", label: "Nov 27, 2025" }, { value: "d-mmmm-yyyy", label: "27 November 2025" }, { value: "dd-mm-yyyy", label: "27/11/2025" }, { value: "yyyy-mm-dd", label: "2025-11-27" }], { ...regional, keywords: ["date format", "miti"] }),
  "regional.timeFormat": choice("regional", "Time format", "12-hour or 24-hour clock.", "12h", [{ value: "12h", label: "12-hour (2:30 PM)" }, { value: "24h", label: "24-hour (14:30)" }], { ...regional, keywords: ["clock", "समय"] }),
  "regional.timeZone": choice("regional", "Time zone", "The clock the school runs on.", "Asia/Kathmandu", [{ value: "Asia/Kathmandu", label: "Nepal (Asia/Kathmandu)" }, { value: "Asia/Kolkata", label: "India (Asia/Kolkata)" }, { value: "Asia/Dubai", label: "Gulf (Asia/Dubai)" }, { value: "UTC", label: "UTC" }], { ...regional, keywords: ["timezone"] }),
  "regional.weekStart": choice("regional", "First day of the week", "The first column of calendars.", "sunday", [{ value: "sunday", label: "Sunday" }, { value: "monday", label: "Monday" }], { ...regional, keywords: ["week", "आइतबार"] }),
  "regional.currencySymbol": choice("regional", "Currency symbol", "Written before every amount.", "Rs", [{ value: "Rs", label: "Rs" }, { value: "NPR", label: "NPR" }], { ...regional, keywords: ["currency", "rupee", "रुपैयाँ"] }),
  "regional.numberGrouping": choice("regional", "Number grouping", "Lakh (4,85,000) or international (485,000).", "lakh", [{ value: "lakh", label: "Lakh (4,85,000)" }, { value: "international", label: "International (485,000)" }], { ...regional, keywords: ["lakh", "comma", "लाख"] }),
  "regional.decimals": choice("regional", "Decimals in amounts", "When paisa are shown.", "auto", [{ value: "auto", label: "Only when needed" }, { value: "none", label: "Never" }, { value: "two", label: "Always two" }], { ...regional, keywords: ["paisa", "decimal"] }),
  "regional.fiscalYearStart": num("regional", "Fiscal year starts in", "The BS month the financial year and receipt numbers restart.", 4, 1, 12, { ...regional, affects: ["Receipt and invoice numbers", "Finance reports"], keywords: ["fiscal", "shrawan", "आर्थिक वर्ष"] }),
  "regional.language": choice("regional", "Language", "The language for new users, month names and day names.", "en", [{ value: "en", label: "English" }, { value: "ne", label: "नेपाली" }], { ...regional, levels: ["school", "role", "user"], personal: "language", keywords: ["language", "bhasa", "भाषा", "nepali"] }),
  "regional.languagesEnabled": json<("en" | "ne")[]>("regional", "Languages switched on", "Languages people may choose.", ["en", "ne"], z.array(z.enum(["en", "ne"])).min(1, "Switch on at least one language."), { ...regional, keywords: ["language", "भाषा"] }),
  "regional.printDigits": choice("regional", "Digits in printouts", "Print numbers as 123 or १२३.", "en", [{ value: "en", label: "English (123)" }, { value: "ne", label: "Nepali (१२३)" }], { ...regional, affects: ["Receipts, report cards, certificates and printed reports"], keywords: ["digits", "ank", "अंक", "print"] }),

  /* ── Appearance & Theme ──────────────────────────────────────────── */
  "appearance.primaryColor": color("appearance", "Main colour", "Buttons, links, highlights and charts.", "#1e6b45", { ...theme, levels: ["school", "role"], keywords: ["theme", "colour", "color", "brand", "रंग"] }),
  "appearance.aiColor": color("appearance", "AI accent colour", "Used only for AI and automation features.", "#8354d4", { ...theme, levels: ["school", "role"], keywords: ["ai", "accent"] }),
  "appearance.statusColors": json<StatusColors>("appearance", "Status colours", "Success, warning, danger and information colours.", { success: null, warning: null, danger: null, info: null }, z.object({ success: z.string().regex(HEX_COLOR).nullable(), warning: z.string().regex(HEX_COLOR).nullable(), danger: z.string().regex(HEX_COLOR).nullable(), info: z.string().regex(HEX_COLOR).nullable() }), { ...theme, keywords: ["status", "advanced"] }),
  "appearance.fontFamily": define<string>("font", "appearance", "Font", "The typeface of the whole app; Nepali text always has a fallback.", "inter", z.string().min(1), { ...theme, levels: ["school", "role"], keywords: ["font", "typeface", "devanagari", "फन्ट", "mukta", "hind"] }),
  "appearance.fontSize": choice("appearance", "Text size", "Makes all text and spacing larger or smaller.", "m", [{ value: "s", label: "Small" }, { value: "m", label: "Medium" }, { value: "l", label: "Large" }, { value: "xl", label: "Extra large" }], { ...theme, levels: ["school", "role", "user"], personal: "fontSize", keywords: ["font size", "zoom", "large text"] }),
  "appearance.density": choice("appearance", "Density", "Comfortable spacing, or compact to fit more on screen.", "comfortable", [{ value: "comfortable", label: "Comfortable" }, { value: "compact", label: "Compact" }], { ...theme, levels: ["school", "role", "user"], personal: "density", keywords: ["spacing", "compact"] }),
  "appearance.corners": choice("appearance", "Corner style", "How round cards and buttons are.", "rounded", [{ value: "rounded", label: "Rounded" }, { value: "soft", label: "Soft" }, { value: "sharp", label: "Sharp" }], { ...theme, keywords: ["radius", "corners"] }),
  "appearance.mode": choice("appearance", "Light or dark", "Light, dark, or following the device.", "light", [{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "system", label: "Same as device" }], { ...theme, levels: ["school", "role", "user"], personal: "mode", keywords: ["dark mode", "night", "theme"] }),
  "appearance.loginBackground": image("appearance", "Sign-in background", "A picture behind the sign-in form.", { requiresConfirm: true, keywords: ["login"] }),
  "appearance.loginWelcome": text("appearance", "Sign-in welcome text", "The greeting on the sign-in page.", "Welcome back", z.string().max(60, "Keep it under 60 characters."), { keywords: ["login", "greeting"] }),

  /* ── Role preferences ────────────────────────────────────────────── */
  "roles.homePage": text("role-preferences", "Home page", "The page that opens after signing in.", "", undefined, { levels: ["school", "role", "user"], personal: "homePage", keywords: ["landing", "start page"] }),
  "roles.widgets": json<WidgetPref[]>("role-preferences", "Dashboard widgets", "Which dashboard cards show, and in what order.", [], z.array(z.object({ id: z.string(), visible: z.boolean() })), { levels: ["school", "role"], keywords: ["dashboard", "cards"] }),
  "roles.personalise": json<PersonalKey[]>("role-preferences", "What people may change", "Choices people can make for themselves.", ["mode"], z.array(z.enum(ALL_PERSONAL as [PersonalKey, ...PersonalKey[]])), { levels: ["school", "role"], keywords: ["personalise", "allow", "theme"] }),
  "roles.notificationChannels": json<NotifyChannel[]>("role-preferences", "Default notification channels", "How this role gets messages unless they choose otherwise.", ["app", "sms", "email"], channels, { levels: ["school", "role"], keywords: ["sms", "email"] }),
  "roles.studentLoginFrom": num("role-preferences", "Student login from class", "Younger classes can't sign in; their parents see everything in the Parent app.", 4, 1, 12, { levels: ["school", "role"], keywords: ["student app", "login", "age", "junior"] }),
  "roles.studentJuniorFrom": num("role-preferences", "Junior mode from class", "A simpler Home and More menu for younger students.", 4, 1, 12, { levels: ["school", "role"], keywords: ["student app", "junior", "simple"] }),
  "roles.studentJuniorTo": num("role-preferences", "Junior mode up to class", "Students above this class get the full app.", 6, 1, 12, { levels: ["school", "role"], keywords: ["student app", "junior", "simple"] }),
  "roles.studentJuniorScores": flag("role-preferences", "Show marks to junior students", "Off: junior students see grades and remarks, without percentages or rank.", false, { levels: ["school", "role"], keywords: ["student app", "junior", "rank", "percentage"] }),
  "roles.studentScoresFrom": num("role-preferences", "Percentages and rank from class", "Students below this class see grades and GPA, without percentages, rank or class averages.", 1, 1, 12, { levels: ["school", "role"], keywords: ["student app", "results", "percentage", "rank", "class average"] }),
  "roles.studentShowRank": flag("role-preferences", "Show rank to students", "Students see their place in the section (“5 of 42”) on their results.", true, { levels: ["school", "role"], keywords: ["student app", "results", "rank", "position"] }),
  "roles.studentShowClassAverage": flag("role-preferences", "Show class averages to students", "Students see the section's average next to their own marks. Never other students' marks.", true, { levels: ["school", "role"], keywords: ["student app", "results", "class average"] }),
  "roles.studentAdmitHoldDues": flag("role-preferences", "Hold admit cards for unpaid fees", "Students with dues see “Contact the office” instead of their admit card. Amounts are never shown to students.", false, { levels: ["school", "role"], keywords: ["student app", "admit card", "fees", "dues"] }),
  "roles.features": json<Partial<Record<FeatureFlag, boolean>>>("role-preferences", "App features", "What parents and students can do in their apps.", {}, z.record(z.boolean()) as z.ZodType<Partial<Record<FeatureFlag, boolean>>>, { levels: ["school", "role"], keywords: ["parent app", "student app"] }),

  /* ── Notifications & Messaging ───────────────────────────────────── */
  "messaging.senderName": text("messaging", "Sender name", "How the school signs its messages and emails.", "School", z.string().trim().min(2, "Enter a sender name.").max(60, "Keep it under 60 characters."), { keywords: ["sender", "from", "sms"] }),
  "messaging.smsSenderId": text("messaging", "SMS sender ID", "The name parents see on an SMS (up to 11 letters or digits).", "SCHOOL", z.string().regex(/^[A-Za-z0-9_]{3,11}$/, "Use 3–11 letters or digits, without spaces."), { keywords: ["sms", "sender id"] }),
  "messaging.replyTo": text("messaging", "Reply-to email", "Where replies to school emails go.", "", email, { keywords: ["email", "reply"] }),
  "messaging.channels": json<Record<MessageType, NotifyChannel[]>>("messaging", "Default channels", "Channels chosen first for each kind of message.", DEFAULT_CHANNELS, z.object({ alert: channels.min(1, "Pick a channel for alerts."), notice: channels.min(1, "Pick a channel for notices."), message: channels.min(1, "Pick a channel for messages."), reminder: channels.min(1, "Pick a channel for reminders.") }), { keywords: ["sms", "app", "email", "channel"] }),
  "messaging.fallbackHours": num("messaging", "SMS fallback after", "Send an SMS when an app message is unread this many hours (0 = never).", 2, 0, 48, { keywords: ["sms", "fallback", "unread"] }),
  "messaging.quietEnabled": flag("messaging", "Quiet hours", "Hold non-urgent messages overnight.", true, { keywords: ["night", "sms"] }),
  "messaging.quietFrom": time("messaging", "Quiet hours start", "Messages due after this wait until morning.", "21:00"),
  "messaging.quietTo": time("messaging", "Quiet hours end", "Held messages are sent at this time.", "07:00"),
  "messaging.emergencyOverride": flag("messaging", "Emergencies ignore quiet hours", "Emergency alerts go out at once, day or night.", true, { keywords: ["emergency"] }),
  "messaging.language": choice("messaging", "Message language", "The language new messages start in.", "en", [{ value: "en", label: "English" }, { value: "ne", label: "नेपाली" }], { keywords: ["sms language", "भाषा"] }),
  "messaging.escalateMinutes": num("messaging", "Escalate urgent notices after", "An urgent notification left unread this many minutes is also sent by SMS.", 30, 5, 240, { keywords: ["escalation", "urgent", "sms"] }),
  "messaging.approvalReminderHours": num("messaging", "Remind approvers after", "Hours an approval may wait before a reminder; twice as long asks the backup approver.", 24, 1, 168, { keywords: ["escalation", "approval", "reminder"] }),
  "messaging.backupApprover": choice("messaging", "Backup approver", "Who is asked when an approval is still waiting after the reminder.", "principal", [{ value: "principal", label: "Principal" }, { value: "school-admin", label: "School Admin" }, { value: "", label: "Nobody" }], { keywords: ["escalation", "approval", "backup"] }),
  "messaging.lowCreditThreshold": num("messaging", "Low SMS credit alert", "Warn when SMS credits fall below this number.", 2000, 0, 1_000_000, { keywords: ["sms", "credits", "balance"] }),

  /* ── Integrations ────────────────────────────────────────────────── */
  "integrations.esewa": gateway("eSewa", "Take fee payments through eSewa.", ["payment", "wallet", "gateway", "भुक्तानी"]),
  "integrations.khalti": gateway("Khalti", "Take fee payments through Khalti.", ["payment", "wallet", "gateway"]),
  "integrations.fonepay": gateway("Fonepay", "Take QR payments through Fonepay.", ["payment", "qr", "gateway"]),
  "integrations.connectips": gateway("ConnectIPS", "Take bank transfers through ConnectIPS.", ["payment", "bank", "gateway"]),
  "integrations.sms": gateway("SMS gateway", "The provider that sends the school's SMS.", ["sms", "sparrow", "aakash"]),
  "integrations.email": gateway("Email (SMTP)", "The mail server that sends the school's email.", ["smtp", "email", "password"]),
  "integrations.calendar": gateway("Calendar sync", "A private iCal feed of the school calendar.", ["ical", "google calendar"]),
  "integrations.backup": gateway("Backup storage", "An off-site place for backup copies.", ["backup", "cloud", "drive"]),
  "integrations.devices": action("integrations", "Attendance devices", "Cameras and readers are managed in Live Monitor.", ["camera", "biometric", "rfid"]),

  /* ── Data & Backup ───────────────────────────────────────────────── */
  "data.autoBackup": flag("data", "Daily automatic backup", "Save a copy of the school's data every day.", true, { sensitive: true, keywords: ["backup"] }),
  "data.backupTime": time("data", "Backup time", "When the daily backup runs.", "02:00", { sensitive: true, keywords: ["backup", "schedule"] }),
  "data.backupKeep": num("data", "Copies to keep", "Older automatic backups are removed.", 7, 1, 60, { sensitive: true, keywords: ["backup"] }),
  "data.retention": json<RetentionRules>("data", "Data retention", "How long old records are kept before removal.", DEFAULT_RETENTION, z.object({ deletedRecordsDays: z.number().int().min(7, "Keep deleted records at least 7 days."), loginHistoryDays: z.number().int().min(30, "Keep sign-in history at least 30 days."), messagesDays: z.number().int().min(30, "Keep messages at least 30 days."), auditMinDays: z.number().int().min(365, "The audit log is kept at least 365 days.") }), { sensitive: true, requiresConfirm: true, keywords: ["delete", "privacy"] }),
  "data.notificationDays": num("data", "Keep notifications for", "Days before a notification is moved to the archive.", 90, 30, 3650, { sensitive: true, keywords: ["notifications", "archive", "retention"] }),
  "data.backups": json<BackupRecord[]>("data", "Backups", "Saved copies of the school's data.", [], z.array(z.object({ id: z.string(), at: z.string(), sizeBytes: z.number(), type: z.enum(["auto", "manual"]), fileName: z.string(), available: z.boolean() })), { keywords: ["backup", "restore", "download"], hidden: true }),
  "data.consents": json<ConsentRecord[]>("data", "Parent consent records", "What parents have agreed to.", [], z.array(z.object({ id: z.string(), parent: z.string(), student: z.string(), consent: z.enum(["photos", "messages", "data-sharing"]), given: z.boolean(), at: z.string() })), { sensitive: true, keywords: ["privacy", "consent"] }),
  "data.deletionRequests": json<DeletionRequest[]>("data", "Data deletion requests", "Requests to erase personal data.", [], z.array(z.object({ id: z.string(), requester: z.string(), about: z.string(), requestedAt: z.string(), status: z.enum(["pending", "in-review", "completed", "rejected"]) })), { sensitive: true, keywords: ["privacy", "delete"] }),
  "data.backupNow": action("data", "Back up now", "Save a copy of all data to a file.", ["backup", "download"]),
  "data.restore": action("data", "Restore a backup", "Replace the data with an earlier copy.", ["restore", "recover"]),
  "data.export": action("data", "Export all data", "One Excel workbook with a sheet for each module.", ["export", "excel", "csv", "download"]),

  /* ── System ──────────────────────────────────────────────────────── */
  "system.maintenance": flag("system", "Maintenance mode", "Only the allowed roles can use the app while it is on.", false, { sensitive: true, requiresConfirm: true, affects: ["Everyone except the allowed roles sees a maintenance page"], keywords: ["offline", "downtime"] }),
  "system.maintenanceMessage": text("system", "Maintenance message", "What people read while the app is closed.", "We are updating the system. Please check back soon.", z.string().trim().min(5, "Write a short message.").max(200, "Keep it under 200 characters."), { sensitive: true }),
  "system.maintenanceUntil": text("system", "Expected back", "When people can use the app again; shown on the maintenance page.", "", z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "Choose a date and time.")]), { sensitive: true, keywords: ["maintenance", "time"] }),
  "system.maintenanceRoles": json<string[]>("system", "Roles that can still sign in", "These roles keep working during maintenance.", ["school-admin", "principal"], z.array(z.string()).refine((r) => r.includes("school-admin"), "School Admin must always keep access."), { sensitive: true }),
  "system.supportEmail": text("system", "Support email", "Where staff send problems with the system.", "", email, { sensitive: true, keywords: ["help", "contact"] }),
  "system.supportPhone": text("system", "Support phone", "A number to call about the system.", "", phone, { sensitive: true, keywords: ["help", "contact"] }),
  "system.aiFeatures": flag("system", "AI features", "Turn off to hide every ✨ AI feature in this school. Nothing is sent to the AI while it is off.", true, { keywords: ["ai", "assistant", "artificial intelligence"] }),
  "system.supportFullAccess": flag("system", "Allow full support access without approval", "Off: the platform's support team needs a School Admin's approval before they can change anything. Read-only access never needs it.", false, { sensitive: true, requiresConfirm: true, keywords: ["support", "access", "approval"] }),
};

export type SettingKey = keyof typeof SETTINGS;
export type SettingValue<K extends SettingKey> = (typeof SETTINGS)[K] extends SettingDef<infer T> ? T : never;
export type SettingValues = { [K in SettingKey]: SettingValue<K> };
export type SettingsPatch = Partial<SettingValues>;

export const SETTING_KEYS = Object.keys(SETTINGS) as SettingKey[];

export const isSettingKey = (key: string): key is SettingKey => Object.prototype.hasOwnProperty.call(SETTINGS, key);

export const settingDef = <K extends SettingKey>(key: K) => SETTINGS[key] as unknown as SettingDef<SettingValue<K>>;

export const sectionKeys = (section: SettingsSectionId) => SETTING_KEYS.filter((k) => SETTINGS[k].section === section);

export const FEATURE_LABEL: Record<FeatureFlag, string> = {
  "parent.fees": "See fees",
  "parent.payOnline": "Pay fees online",
  "parent.results": "See published results",
  "parent.messageTeachers": "Message teachers",
  "parent.applyLeave": "Apply for leave",
  "parent.attendance": "See attendance",
  "parent.timetable": "See the timetable",
  "student.timetable": "See the timetable",
  "student.results": "See results",
  "student.homework": "See homework",
  "student.notices": "See notices",
  "student.attendance": "See attendance",
  "student.messages": "Messages",
  "student.requests": "Requests",
  "student.fees": "See fees",
  "student.aiHelper": "AI Study Helper",
  "student.quizzes": "Quizzes",
  "student.onlineClasses": "Online classes",
  "student.leave": "Leave requests (Class 11–12)",
};

export const PERSONAL_LABEL: Record<PersonalKey, string> = {
  language: "Language",
  calendar: "Calendar display",
  mode: "Light or dark theme",
  fontSize: "Text size",
  density: "Density",
  homePage: "Home page",
  quietHours: "Notification quiet hours",
};
