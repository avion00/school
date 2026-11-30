/** Password rules, strength, readable temporary passwords and the mock hash. Pure. */
import { checkPassword, type PasswordRule } from "@/lib/access/security";

export { checkPassword, passwordRuleText } from "@/lib/access/security";

/** The school's rules, each marked when met (the checklist under a new password). */
export function ruleChecks(password: string, rule: PasswordRule): { label: string; met: boolean }[] {
  return [
    { label: `At least ${rule.minLength} characters`, met: password.length >= rule.minLength },
    ...(rule.requireUppercase ? [{ label: "A capital letter", met: /[A-Z]/.test(password) }] : []),
    ...(rule.requireNumber ? [{ label: "A number", met: /\d/.test(password) }] : []),
    ...(rule.requireSymbol ? [{ label: "A symbol such as ! or #", met: /[^A-Za-z0-9]/.test(password) }] : []),
  ];
}

export function strengthOf(password: string): { value: number; label: string; tone: "danger" | "warning" | "success" } {
  const score = [password.length >= 8, password.length >= 12, /[a-z]/.test(password) && /[A-Z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password)].filter(Boolean).length;
  if (score <= 2) return { value: password ? 30 : 0, label: password ? "Weak" : "—", tone: "danger" };
  return score === 3 ? { value: 60, label: "Fair", tone: "warning" } : { value: score === 4 ? 80 : 100, label: "Strong", tone: "success" };
}

/** Short, easy to read aloud, with nothing that looks like something else. */
export const WORDS = [
  "Kite", "River", "Mango", "Tiger", "Cloud", "Lotus", "Panda", "Maple", "Coral", "Eagle", "Stone", "Peach", "Cedar", "Comet", "Daisy",
  "Ember", "Frost", "Grape", "Heron", "Jasmine", "Lemon", "Meadow", "Ocean", "Pearl", "Robin", "Sunny", "Tulip", "Willow", "Zebra", "Bamboo",
];

/** Random integers in [0, n). */
export type Random = (n: number) => number;

export const secureRandom: Random = (n) => globalThis.crypto.getRandomValues(new Uint32Array(1))[0] % n;

/** "Sun-4827-Kite": the school's short name, four digits and a word, long enough for the rule. */
export function temporaryPassword(school: string, rule: PasswordRule, random: Random = secureRandom): string {
  const short = school.replace(/[^A-Za-z]/g, "").slice(0, 3) || "Edu";
  const prefix = short[0].toUpperCase() + short.slice(1).toLowerCase();
  let password = `${prefix}-${1000 + random(9000)}-${WORDS[random(WORDS.length)]}`;
  while (password.length < rule.minLength) password += `-${WORDS[random(WORDS.length)]}`;
  // The hyphens satisfy a symbol rule; capitals and digits are always there.
  return checkPassword(password, rule).length ? `${password}-${10 + random(90)}` : password;
}

/**
 * Mock hash (FNV-1a, salted with the account id). It only keeps plain passwords
 * out of saved demo data; it is NOT secure, and the server must hash properly.
 */
export function mockHash(accountId: string, password: string): string {
  let h = 2166136261;
  const text = `${accountId}\u0000${password}`;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return `mock$${(h >>> 0).toString(16).padStart(8, "0")}`;
}
