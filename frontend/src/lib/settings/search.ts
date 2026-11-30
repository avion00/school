/**
 * Search over every setting and section: labels first, then keywords
 * (including a few Nepali words), then help text.
 */
import type { SettingsSectionId } from "@/types/settings";

import { SETTING_KEYS, settingDef, type SettingKey } from "./schema";
import { GROUP_LABEL, SECTIONS, sectionInfo, settingsPath } from "./sections";

export interface SearchResult {
  id: string;
  section: SettingsSectionId;
  /** Set for a single setting (deep link with ?field=). */
  field: SettingKey | null;
  label: string;
  help: string;
  /** "School · Regional & Language" */
  where: string;
  to: string;
  score: number;
}

export interface SearchOptions {
  /** Sections the person can open (default: all). */
  sections?: ReadonlySet<SettingsSectionId>;
  /** Shared settings the person may change for themselves: found under My Preferences. */
  personal?: ReadonlySet<SettingKey>;
  limit?: number;
}

const norm = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

/** How well one query matches a label, keywords and help; 0 = not at all. */
export function scoreMatch(query: string, label: string, keywords: readonly string[] = [], help = ""): number {
  const q = norm(query);
  if (!q) return 0;
  const l = norm(label);
  const words = keywords.map(norm);
  if (l === q) return 100;
  if (l.startsWith(q)) return 85;
  if (words.includes(q)) return 75;
  if (` ${l}`.includes(` ${q}`)) return 70;
  if (l.includes(q)) return 60;
  if (words.some((w) => w.startsWith(q))) return 50;
  if (words.some((w) => w.includes(q))) return 40;
  const h = norm(help);
  if (h.includes(q)) return 25;
  // Every word somewhere ("date format", "sms sender").
  const all = `${l} ${words.join(" ")} ${h}`;
  const parts = q.split(" ");
  return parts.length > 1 && parts.every((p) => all.includes(p)) ? 20 : 0;
}

export function searchSettings(query: string, { sections, personal, limit = 20 }: SearchOptions = {}): SearchResult[] {
  const open = (id: SettingsSectionId) => !sections || sections.has(id);
  const results: SearchResult[] = [];
  const where = (id: SettingsSectionId) => `${GROUP_LABEL[sectionInfo(id).group]} · ${sectionInfo(id).label}`;

  for (const info of SECTIONS) {
    if (!open(info.id)) continue;
    const score = scoreMatch(query, info.label, info.keywords, info.description);
    if (score) results.push({ id: info.id, section: info.id, field: null, label: info.label, help: info.description, where: GROUP_LABEL[info.group], to: settingsPath(info.id), score: score - 20 });
  }
  for (const key of SETTING_KEYS) {
    const def = settingDef(key);
    if (def.hidden) continue;
    const section = open(def.section) ? def.section : personal?.has(key) && open("preferences") ? "preferences" : null;
    if (!section) continue;
    const score = scoreMatch(query, def.label, def.keywords, def.help);
    if (score) results.push({ id: key, section, field: key, label: def.label, help: def.help, where: where(section), to: settingsPath(section, key), score });
  }
  return results.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label)).slice(0, limit);
}
