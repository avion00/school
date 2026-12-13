/**
 * Enforcement: a school may be stricter than the platform, never weaker.
 * Pure; the access session and the settings resolver both use it.
 */
import type { SecurityRules } from "@/lib/access/security";

import { PLATFORM_KEYS, platformDef, type EnforceKind, type PlatformKey, type PlatformSettingDef } from "./schema";

export interface Enforced<T> {
  value: T;
  /** The school's own value was replaced (weaker than allowed, or locked). */
  clamped: boolean;
}

/** The value a school ends up with under one enforced platform value. */
export function enforceValue<T>(kind: EnforceKind, platform: T, school: T | undefined): Enforced<T> {
  if (school === undefined) return { value: platform, clamped: false };
  switch (kind) {
    case "min":
      return typeof school === "number" && typeof platform === "number" && school < platform ? { value: platform, clamped: true } : { value: school, clamped: false };
    case "max":
      return typeof school === "number" && typeof platform === "number" && school > platform ? { value: platform, clamped: true } : { value: school, clamped: false };
    case "on":
      return platform === true && school !== true ? { value: platform, clamped: true } : { value: school, clamped: false };
    case "lock":
      return { value: platform, clamped: JSON.stringify(platform) !== JSON.stringify(school) };
  }
}

/** Would this school value be weaker than the platform allows? */
export const isWeaker = <T>(kind: EnforceKind, platform: T, school: T) => enforceValue(kind, platform, school).clamped;

/** "Set by platform (min 10)" */
export function enforcedNote(def: PlatformSettingDef, value: unknown): string {
  if (def.enforce === "min") return `Set by platform (min ${value as number})`;
  if (def.enforce === "max") return `Set by platform (max ${value as number})`;
  if (def.enforce === "on") return value === true ? "Set by platform (required)" : "School's choice";
  return "Set by platform";
}

/* ── Security rules ───────────────────────────────────────────────────── */

/** The enforced platform keys bound to one of a school's security rules. */
export const SECURITY_RULE_KEYS = PLATFORM_KEYS.filter((k) => {
  const def = platformDef(k) as PlatformSettingDef;
  return def.scope === "school-enforced" && !!def.schoolRule && !!def.enforce;
});

/** Read a rule from a school's rules ("password.minLength", "twoStepRoles:principal"). */
export function readRule(rules: SecurityRules, path: string): unknown {
  if (path.startsWith("twoStepRoles:")) return rules.twoStepRoles.includes(path.slice("twoStepRoles:".length));
  return path.split(".").reduce<unknown>((o, part) => (o as Record<string, unknown> | undefined)?.[part], rules);
}

function writeRule(rules: SecurityRules, path: string, value: unknown): SecurityRules {
  if (path.startsWith("twoStepRoles:")) {
    const role = path.slice("twoStepRoles:".length);
    const has = rules.twoStepRoles.includes(role);
    if (value === has) return rules;
    return { ...rules, twoStepRoles: value ? [...rules.twoStepRoles, role] : rules.twoStepRoles.filter((r) => r !== role) };
  }
  const [head, tail] = path.split(".");
  if (!tail) return { ...rules, [head]: value };
  return { ...rules, [head]: { ...(rules[head as keyof SecurityRules] as object), [tail]: value } };
}

export interface RuleLock {
  key: PlatformKey;
  kind: EnforceKind;
  value: unknown;
  note: string;
  /** The school's own value was weaker and is not in force. */
  clamped: boolean;
}

/**
 * A school's rules with the platform's enforced values applied, and which rules
 * the platform holds. `platform` holds the platform's current values.
 */
export function enforceSecurityRules(rules: SecurityRules, platform: Partial<Record<PlatformKey, unknown>>): { rules: SecurityRules; locks: Record<string, RuleLock> } {
  let next = rules;
  const locks: Record<string, RuleLock> = {};
  for (const key of SECURITY_RULE_KEYS) {
    const def = platformDef(key) as PlatformSettingDef;
    const value = key in platform ? platform[key] : def.default;
    const path = def.schoolRule!;
    const kind = def.enforce!;
    // "on" holds nothing while the platform leaves it off.
    if (kind === "on" && value !== true) continue;
    const result = enforceValue(kind, value, readRule(next, path));
    if (result.clamped) next = writeRule(next, path, result.value);
    locks[path] = { key, kind, value, note: enforcedNote(def, value), clamped: result.clamped };
  }
  return { rules: next, locks };
}

/** Which of a school's own rules are weaker than the platform's (for impact). */
export function weakerRules(rules: SecurityRules, platform: Partial<Record<PlatformKey, unknown>>): RuleLock[] {
  return Object.values(enforceSecurityRules(rules, platform).locks).filter((l) => l.clamped);
}
