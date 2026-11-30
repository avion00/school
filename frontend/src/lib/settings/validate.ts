/**
 * Checks for single values (the schema) and rules that involve several
 * settings at once.
 */
import type { AcademicYearSetting, LanguageId, SchoolShift } from "@/types/settings";

import { MIN_CONTRAST, primaryContrast } from "./contrast";
import { isSettingKey, settingDef, type SettingKey, type SettingValues } from "./schema";

export interface Issue {
  key: SettingKey;
  message: string;
  severity: "error" | "warning";
}

/** Why a value is not acceptable, or null. */
export function validateValue(key: SettingKey, value: unknown): string | null {
  const result = settingDef(key).schema.safeParse(value);
  return result.success ? null : result.error.issues[0]?.message ?? "This value isn't valid.";
}

/** Term dates sit inside their year, in order, without overlapping. */
export function validateYears(years: AcademicYearSetting[]): string[] {
  const problems: string[] = [];
  if (years.length && years.filter((y) => y.status === "current").length !== 1) problems.push("Exactly one academic year must be the current one.");
  const names = new Set<string>();
  for (const year of years) {
    if (names.has(year.name)) problems.push(`${year.name} appears twice.`);
    names.add(year.name);
    if (year.end <= year.start) problems.push(`${year.name}: the end date must be after the start date.`);
    const terms = [...year.terms].sort((a, b) => a.start.localeCompare(b.start));
    terms.forEach((term, i) => {
      if (term.end <= term.start) problems.push(`${year.name} ${term.name}: the end date must be after the start date.`);
      if (term.start < year.start || term.end > year.end) problems.push(`${year.name} ${term.name} must fall inside the academic year.`);
      if (i > 0 && term.start <= terms[i - 1].end) problems.push(`${year.name} ${term.name} overlaps ${terms[i - 1].name}.`);
    });
  }
  const sorted = [...years].sort((a, b) => a.start.localeCompare(b.start));
  sorted.forEach((y, i) => {
    if (i > 0 && y.start <= sorted[i - 1].end) problems.push(`${y.name} overlaps ${sorted[i - 1].name}.`);
  });
  return problems;
}

/** School hours must run forwards. */
export function validateShifts(shifts: Pick<SchoolShift, "name" | "from" | "to">[]): string[] {
  return shifts.filter((s) => s.to <= s.from).map((s) => `${s.name || "A shift"} must end after it starts.`);
}

/** What printed documents still need before the letterhead counts as complete. */
export function letterheadStatus(values: { "school.name": string; "school.logo": string | null; "school.street": string; "school.municipality": string; "school.district": string; "school.phone": string }) {
  const missing: { key: SettingKey; label: string }[] = [];
  if (values["school.name"].trim().length < 2) missing.push({ key: "school.name", label: "School name" });
  if (!values["school.logo"]) missing.push({ key: "school.logo", label: "Logo" });
  if (![values["school.street"], values["school.municipality"], values["school.district"]].some((v) => v.trim())) missing.push({ key: "school.municipality", label: "Address" });
  if (!values["school.phone"].trim()) missing.push({ key: "school.phone", label: "Phone" });
  return { complete: missing.length === 0, missing };
}

/**
 * Validates a change against the values that would then be in force. Errors
 * block the save; warnings are shown and allowed.
 */
export function validateChanges(patch: Partial<SettingValues>, effective: SettingValues): Issue[] {
  const issues: Issue[] = [];
  const keys = Object.keys(patch).filter(isSettingKey);
  const next = { ...effective, ...patch };
  const touched = (...list: SettingKey[]) => list.some((k) => keys.includes(k));
  const error = (key: SettingKey, message: string) => issues.push({ key, message, severity: "error" });

  for (const key of keys) {
    if (patch[key] === undefined) continue;
    const message = validateValue(key, patch[key]);
    if (message) error(key, message);
  }
  if (issues.length) return issues;

  if (touched("academic.years")) validateYears(next["academic.years"]).forEach((m) => error("academic.years", m));
  if (touched("academic.shifts")) validateShifts(next["academic.shifts"]).forEach((m) => error("academic.shifts", m));

  if (touched("regional.languagesEnabled", "regional.language", "messaging.language")) {
    const enabled: LanguageId[] = next["regional.languagesEnabled"];
    for (const key of ["regional.language", "messaging.language"] as const) {
      if (touched(key, "regional.languagesEnabled") && !enabled.includes(next[key])) error(key, "Choose a language that is switched on.");
    }
  }

  if (touched("messaging.quietFrom", "messaging.quietTo", "messaging.quietEnabled") && next["messaging.quietEnabled"] && next["messaging.quietFrom"] === next["messaging.quietTo"]) {
    error("messaging.quietTo", "Quiet hours need different start and end times.");
  }
  if (touched("notifications.quietFrom", "notifications.quietTo", "notifications.quietEnabled") && next["notifications.quietEnabled"] && next["notifications.quietFrom"] === next["notifications.quietTo"]) {
    error("notifications.quietTo", "Quiet hours need different start and end times.");
  }

  if (touched("appearance.primaryColor")) {
    const ratio = primaryContrast(next["appearance.primaryColor"]);
    if (ratio < MIN_CONTRAST) error("appearance.primaryColor", `Hard to read: white text on this colour has ${ratio.toFixed(1)}:1 contrast; it needs ${MIN_CONTRAST}:1. Choose a darker shade.`);
  }

  const printing: SettingKey[] = ["school.name", "school.logo", "school.street", "school.municipality", "school.district", "school.phone"];
  if (touched(...printing)) {
    for (const item of letterheadStatus(next).missing) {
      // A missing logo still prints (with the default emblem); the rest are required.
      if (item.key === "school.logo") issues.push({ key: item.key, message: "Add a logo to finish the letterhead.", severity: "warning" });
      else error(item.key, `${item.label} is needed on printed documents.`);
    }
  }
  return issues;
}

export const errorsOnly = (issues: Issue[]) => issues.filter((i) => i.severity === "error");
