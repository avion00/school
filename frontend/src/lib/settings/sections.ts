/**
 * The Settings sections: names, descriptions, groups and who may open them.
 */
import type { Permission } from "@/lib/access/permissions";
import type { SettingsGroupId, SettingsSectionId } from "@/types/settings";

export interface SectionInfo {
  id: SettingsSectionId;
  group: SettingsGroupId;
  label: string;
  description: string;
  /** Any one of these opens the section; none = every signed-in person. */
  permissions: Permission[];
  keywords: string[];
}

export const GROUP_LABEL: Record<SettingsGroupId, string> = {
  account: "My Account",
  school: "School",
  communication: "Communication & Integrations",
  modules: "Module Settings",
  system: "System",
};

export const GROUPS = Object.keys(GROUP_LABEL) as SettingsGroupId[];

const s = (id: SettingsSectionId, group: SettingsGroupId, label: string, description: string, permissions: Permission[] = [], keywords: string[] = []): SectionInfo => ({ id, group, label, description, permissions, keywords });

export const SECTIONS: SectionInfo[] = [
  s("profile", "account", "My Profile", "Your name, photo, contact details and signature.", [], ["account"]),
  s("security", "account", "Password & Security", "Password, two-step sign-in and your devices.", [], ["password", "2fa", "sessions", "पासवर्ड"]),
  s("notifications", "account", "My Notifications", "Choose what reaches you, and how.", [], ["alerts", "sms"]),
  s("preferences", "account", "My Preferences", "Language, calendar, theme and text size for you.", [], ["theme", "language", "dark mode"]),
  s("setup", "school", "Setup Checklist", "Everything to finish before the school goes live.", ["settings.setup.edit"], ["start", "onboarding"]),
  s("school-profile", "school", "School Profile & Branding", "Name, logo, address and the letterhead on documents.", ["settings.school-profile.edit"], ["logo", "letterhead", "address"]),
  s("academic", "school", "Academic Year & Structure", "Years, terms, shifts and the new year rollover.", ["settings.academic.edit"], ["session", "term", "rollover"]),
  s("regional", "school", "Regional & Language", "Calendar, date and number formats, currency, language.", ["settings.regional.edit"], ["date format", "bs", "currency", "भाषा"]),
  s("appearance", "school", "Appearance & Theme", "Colours, font, text size and the sign-in page.", ["settings.appearance.edit"], ["theme", "color", "font"]),
  s("role-preferences", "school", "Role Preferences", "Home pages, dashboard widgets and what each role may change.", ["settings.role-preferences.edit"], ["widgets", "parent app"]),
  s("messaging", "communication", "Notifications & Messaging", "Sender names, channels, quiet hours and SMS alerts.", ["settings.messaging.edit"], ["sms", "email"]),
  s("integrations", "communication", "Integrations", "Payment gateways, SMS, email, calendar and storage.", ["settings.integrations.edit", "settings.integrations.payments"], ["esewa", "khalti", "smtp", "api key"]),
  s("modules", "modules", "Module Settings", "Rules owned by Attendance, Exams, Finance and more.", [], ["rules", "grading", "fees"]),
  s("attendance", "modules", "Attendance Rules", "School hours, check-in methods, late and absent rules, holidays and alerts.", ["attendance.edit"], ["working days", "school hours", "late", "absent", "holiday", "face recognition"]),
  s("timetable", "modules", "Timetable Rules", "Teacher limits, subject placement, rooms and who hears about a new timetable.", ["timetable.edit"], ["periods", "workload", "rooms", "labs", "constraints", "core subjects"]),
  s("data", "system", "Data & Backup", "Backups, restore, export, retention and privacy.", ["settings.data.edit"], ["backup", "export"]),
  s("history", "system", "Change History", "Who changed which setting, and undo.", ["settings.history.view"], ["audit", "log", "undo"]),
  s("billing", "system", "Subscription & Billing", "Your plan, usage, invoices and payments to SchoolOS.", ["settings.billing.manage"], ["plan", "invoice", "upgrade", "pay", "subscription", "esewa"]),
  s("system", "system", "System & About", "Health, version, maintenance mode and support.", ["settings.system.view", "settings.system.edit"], ["version", "maintenance", "support"]),
];

export const sectionInfo = (id: SettingsSectionId) => SECTIONS.find((x) => x.id === id)!;

export const isSectionId = (id: string | undefined): id is SettingsSectionId => SECTIONS.some((x) => x.id === id);

export const settingsPath = (section: SettingsSectionId, field?: string) => `/settings/${section}${field ? `?field=${encodeURIComponent(field)}` : ""}`;

/** The permission needed to save a section's school settings (null: your own account). */
export const editPermission = (section: SettingsSectionId): Permission | null => {
  const info = sectionInfo(section);
  if (info.group === "account" || section === "modules") return null;
  if (section === "history") return "settings.history.edit";
  if (section === "system") return "settings.system.edit";
  return info.permissions[0];
};
