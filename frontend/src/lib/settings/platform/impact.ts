/**
 * What a platform change does to schools, in plain words: which schools it
 * reaches (all, new ones only, or those whose own value conflicts) and a few
 * examples ("Sunrise uses 6-character passwords — will be raised to 8").
 */
import { enforceValue } from "./enforce";
import { formatPlatformValue, platformDef, type PlatformKey, type PlatformSettingDef } from "./schema";

export interface SchoolValue {
  schoolId: string;
  name: string;
  /** The school's own value for the setting (undefined: the school has none). */
  value?: unknown;
}

export type ImpactMode = "none" | "console" | "all" | "new-only" | "conflicting" | "existing";

export interface AffectedSchool {
  schoolId: string;
  name: string;
  before: unknown;
  after: unknown;
}

export interface Impact {
  mode: ImpactMode;
  affected: AffectedSchool[];
  /** Schools the platform has. */
  total: number;
  summary: string;
  examples: string[];
}

export interface ImpactOptions {
  /** School defaults: also change existing schools whose value differs. */
  applyToExisting?: boolean;
  /** How many examples to spell out. */
  examples?: number;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "6-character passwords", "5 tries" — the school's value as it reads in a sentence. */
function phrase(key: PlatformKey, value: unknown): string {
  if (key === "security.passwordMinLength") return `${value as number}-character passwords`;
  return formatPlatformValue(key, value);
}

function verb(def: PlatformSettingDef, before: unknown, after: unknown): string {
  if (typeof before === "number" && typeof after === "number") return after > before ? "raised" : "lowered";
  if (typeof after === "boolean") return after ? "turned on" : "turned off";
  return def.enforce === "lock" ? "set" : "changed";
}

export function impactOf(key: PlatformKey, before: unknown, after: unknown, schools: readonly SchoolValue[], options: ImpactOptions = {}): Impact {
  const def = platformDef(key) as PlatformSettingDef;
  const total = schools.length;
  const show = options.examples ?? 3;
  const same = JSON.stringify(before) === JSON.stringify(after);

  if (same) return { mode: "none", affected: [], total, summary: "No change.", examples: [] };
  if (def.consoleOnly) return { mode: "console", affected: [], total, summary: "Only the platform console and its team. No school is affected.", examples: [] };

  if (def.scope === "school-enforced" && def.enforce) {
    const affected = schools.flatMap((s) => {
      const result = enforceValue(def.enforce!, after, s.value);
      return result.clamped ? [{ schoolId: s.schoolId, name: s.name, before: s.value, after: result.value }] : [];
    });
    const examples = affected.slice(0, show).map((a) => `${a.name} uses ${phrase(key, a.before)} — will be ${verb(def, a.before, a.after)} to ${formatPlatformValue(key, a.after)}.`);
    const loosened = def.enforce === "min" ? (after as number) < (before as number) : def.enforce === "max" ? (after as number) > (before as number) : def.enforce === "on" ? after === false : false;
    const summary = affected.length
      ? `${plural(affected.length, "school")} of ${total} will change to meet the new rule. Schools already stricter keep their own value.`
      : loosened
        ? "Schools may now choose a looser value. No school changes until it does."
        : `All ${plural(total, "school")} already meet this. Nothing changes for them.`;
    return { mode: "conflicting", affected, total, summary, examples };
  }

  if (def.scope === "school-default") {
    if (!options.applyToExisting) return { mode: "new-only", affected: [], total, summary: "Only schools created from now on start with this. Existing schools keep their own value.", examples: [] };
    const affected = schools.filter((s) => JSON.stringify(s.value) !== JSON.stringify(after)).map((s) => ({ schoolId: s.schoolId, name: s.name, before: s.value, after }));
    const examples = affected.slice(0, show).map((a) => `${a.name}: ${formatPlatformValue(key, a.before)} → ${formatPlatformValue(key, after)}.`);
    return { mode: "existing", affected, total, summary: affected.length ? `New schools, and ${plural(affected.length, "existing school")} whose value is different.` : "New schools. Every existing school already uses this.", examples };
  }

  const affected = schools.map((s) => ({ schoolId: s.schoolId, name: s.name, before, after }));
  return { mode: "all", affected, total, summary: `Every school sees this at once (${plural(total, "school")}).`, examples: [] };
}

/** Totals over several changes: schools reached at least once. */
export function combinedReach(impacts: readonly Impact[]): number {
  return new Set(impacts.flatMap((i) => i.affected.map((a) => a.schoolId))).size;
}
