/**
 * Automatic usernames: `{firstname}.{lastname}.{school}`, parents
 * `{firstname}.{lastname}.p.{school}`, and (if the school chooses) students
 * `{school}.{admissionno}`. Lower-case ASCII, unique across the platform. Pure.
 */
export type StudentUsernameStyle = "name" | "admission";

export const USERNAME_MIN = 4;
export const USERNAME_MAX = 32;

/** Devanagari to Latin, enough for names. */
const INDEPENDENT: Record<string, string> = { अ: "a", आ: "a", इ: "i", ई: "i", उ: "u", ऊ: "u", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au" };
const CONSONANT: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "ng", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "ny", ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n",
  त: "t", थ: "th", द: "d", ध: "dh", न: "n", प: "p", फ: "ph", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", व: "w", श: "sh",
  ष: "sh", स: "s", ह: "h",
};
const SIGN: Record<string, string> = { "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ं": "n", "ँ": "n", "ः": "h" };
const VIRAMA = "्";

export function transliterate(text: string): string {
  const chars = [...text];
  let out = "";
  chars.forEach((c, i) => {
    if (c in CONSONANT) {
      const next = chars[i + 1];
      // A consonant carries "a" unless a vowel sign or virama follows, or it ends the word.
      const ends = !next || !(next in CONSONANT || next in INDEPENDENT);
      out += CONSONANT[c] + (next === VIRAMA || (next && next in SIGN && !"ंँः".includes(next)) || ends ? "" : "a");
    } else out += INDEPENDENT[c] ?? SIGN[c] ?? (c === VIRAMA ? "" : c);
  });
  return out;
}

/** One name part: transliterated, accents stripped, letters and digits only. */
export const asciiPart = (text: string) => transliterate(text).normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "");

/** "SUN01" → "sun". */
export const schoolShort = (code: string) => asciiPart(code).replace(/\d+$/, "") || asciiPart(code) || "school";

/**
 * The school part of its usernames: the code's letters, or the whole code when
 * another school's letters are the same ("SUN01" and "SUN02" → sun01, sun02).
 */
export function loginShort(code: string, otherCodes: readonly string[] = []): string {
  const short = schoolShort(code);
  return otherCodes.some((c) => schoolShort(c) === short) ? asciiPart(code) : short;
}

export type UsernameAccount = "admin" | "teacher" | "staff" | "student" | "parent";

export interface UsernameInput {
  name: string;
  school: string;
  type: UsernameAccount;
  admissionNo?: string | null;
  studentStyle?: StudentUsernameStyle;
}

const HONORIFIC = /^(dr|mr|mrs|ms|prof|er)\.?\s+/i;

/** First and last name parts ("Dr. Ramesh Kumar Sharma" → ramesh, sharma). */
function nameParts(name: string): string[] {
  const parts = name.trim().replace(HONORIFIC, "").split(/\s+/).map(asciiPart).filter(Boolean);
  return parts.length > 2 ? [parts[0], parts[parts.length - 1]] : parts;
}

/** Shortens the name parts so the suffix (and a number) still fit. */
function fit(parts: string[], suffix: string, number: string): string {
  const room = USERNAME_MAX - suffix.length - number.length;
  let body = parts.join(".") || "user";
  if (body.length > room) body = body.slice(0, Math.max(1, room)).replace(/\.+$/, "");
  return `${body}${number}${suffix}`;
}

/** The first free username; clashes get a number: aarav.thapa2.sun. */
export function generateUsername(input: UsernameInput, taken: ReadonlySet<string>): string {
  const school = asciiPart(input.school) || "school";
  const admission = asciiPart(input.admissionNo ?? "");
  if (input.type === "student" && input.studentStyle === "admission" && admission) {
    const base = `${school}.${admission}`.slice(0, USERNAME_MAX - 3);
    let candidate = base;
    for (let n = 2; taken.has(candidate); n++) candidate = `${base}.${n}`;
    return candidate;
  }
  const suffix = input.type === "parent" ? `.p.${school}` : `.${school}`;
  const parts = nameParts(input.name);
  let candidate = fit(parts, suffix, "");
  for (let n = 2; taken.has(candidate); n++) candidate = fit(parts, suffix, String(n));
  return candidate;
}

/** A platform user's username, chosen from their name. */
export function generatePlatformUsername(name: string, taken: ReadonlySet<string>): string {
  const parts = nameParts(name);
  let candidate = fit(parts, "", "");
  for (let n = 2; taken.has(candidate) || candidate.length < USERNAME_MIN; n++) candidate = fit(parts, "", String(n));
  return candidate;
}

/** What is wrong with a username someone typed; null when it may be used. */
export function usernameProblem(username: string, taken: ReadonlySet<string> = new Set()): string | null {
  if (username.length < USERNAME_MIN || username.length > USERNAME_MAX) return `Use ${USERNAME_MIN}–${USERNAME_MAX} characters.`;
  if (!/^[a-z0-9.]+$/.test(username)) return "Use small letters, numbers and dots only.";
  if (/^\.|\.$|\.\./.test(username)) return "A dot can't start or end it, or follow another dot.";
  if (/^\d+$/.test(username.replace(/\./g, ""))) return "Include at least one letter.";
  return taken.has(username) ? "That username is already taken." : null;
}
