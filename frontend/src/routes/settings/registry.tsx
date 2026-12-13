import type { ComponentType } from "react";

import type { SettingsSectionId } from "@/types/settings";

type Loader = () => Promise<ComponentType>;

/** One chunk per section, fetched the first time it is opened. */
export const SECTION_LOADERS: Record<SettingsSectionId, Loader> = {
  profile: () => import("./sections/ProfileSection").then((m) => m.ProfileSection),
  security: () => import("./sections/SecuritySection").then((m) => m.SecuritySection),
  notifications: () => import("./sections/NotificationsSection").then((m) => m.NotificationsSection),
  preferences: () => import("./sections/PreferencesSection").then((m) => m.PreferencesSection),
  setup: () => import("./sections/SetupSection").then((m) => m.SetupSection),
  "school-profile": () => import("./sections/SchoolProfileSection").then((m) => m.SchoolProfileSection),
  academic: () => import("./sections/AcademicSection").then((m) => m.AcademicSection),
  regional: () => import("./sections/RegionalSection").then((m) => m.RegionalSection),
  appearance: () => import("./sections/AppearanceSection").then((m) => m.AppearanceSection),
  "role-preferences": () => import("./sections/RolePreferencesSection").then((m) => m.RolePreferencesSection),
  messaging: () => import("./sections/MessagingSection").then((m) => m.MessagingSection),
  integrations: () => import("./sections/IntegrationsSection").then((m) => m.IntegrationsSection),
  modules: () => import("./sections/ModulesSection").then((m) => m.ModulesSection),
  attendance: () => import("./sections/AttendanceSection").then((m) => m.AttendanceSection),
  timetable: () => import("./sections/TimetableSection").then((m) => m.TimetableSection),
  data: () => import("./sections/DataSection").then((m) => m.DataSection),
  history: () => import("./sections/HistorySection").then((m) => m.HistorySection),
  system: () => import("./sections/SystemSection").then((m) => m.SystemSection),
  billing: () => import("./sections/BillingSection").then((m) => m.BillingSection),
};

/** Sections already fetched, so opening one again draws it at once. */
export const loadedSections = new Map<SettingsSectionId, ComponentType>();

export const loadSection = (id: SettingsSectionId) =>
  SECTION_LOADERS[id]().then((component) => {
    loadedSections.set(id, component);
    return component;
  });
