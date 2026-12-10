import type { ChipTone } from "@/components/ui/StatusChip";
import type { AppStatus, EngagementBand, ParentLanguage, ParentTab, Relation } from "@/types/parents";

export const RELATION_LABEL: Record<Relation, string> = {
  father: "Father",
  mother: "Mother",
  guardian: "Guardian",
  grandparent: "Grandparent",
  sibling: "Sibling",
  other: "Other",
};

export const APP_STATUS: Record<AppStatus, { label: string; tone: ChipTone }> = {
  active: { label: "On the app", tone: "success" },
  invited: { label: "Invited", tone: "info" },
  "not-invited": { label: "Not on app", tone: "neutral" },
};

export const BAND: Record<EngagementBand, { label: string; tone: ChipTone }> = {
  high: { label: "High", tone: "success" },
  medium: { label: "Medium", tone: "warning" },
  low: { label: "Low", tone: "danger" },
};

export const LANGUAGE_LABEL: Record<ParentLanguage, string> = { en: "English", ne: "Nepali" };

export const PARENT_TABS: ParentTab[] = ["all", "fathers", "mothers", "others", "not-on-app", "missing-contact", "with-dues", "pta"];
export const PARENT_TAB_LABEL: Record<ParentTab, string> = {
  all: "All",
  fathers: "Fathers",
  mothers: "Mothers",
  others: "Other Guardians",
  "not-on-app": "Not on App",
  "missing-contact": "Missing Contact",
  "with-dues": "With Dues",
  pta: "PTA Members",
};

export const PARENT_TAB_EMPTY: Record<ParentTab, string> = {
  all: "No parents match these filters",
  fathers: "No fathers match these filters",
  mothers: "No mothers match these filters",
  others: "No other guardians match these filters",
  "not-on-app": "Every parent here is on the app",
  "missing-contact": "Every parent here has a verified phone",
  "with-dues": "No families here owe fees",
  pta: "No PTA members match these filters",
};

/** "Last active 3 days ago" in plain words. */
export function lastActive(days: number | null): string {
  if (days === null) return "Never signed in";
  if (days === 0) return "Active today";
  if (days === 1) return "Active yesterday";
  if (days < 30) return `Active ${days} days ago`;
  const months = Math.round(days / 30);
  return `Active ${months} ${months === 1 ? "month" : "months"} ago`;
}
