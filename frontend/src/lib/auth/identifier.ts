/** What someone typed to sign in: an email address, a phone number or a username. Pure. */
export type IdentifierKind = "email" | "phone" | "username";

/** Nepali mobile numbers: ten digits starting 97 or 98, with or without +977. */
const MOBILE = /^9[678]\d{8}$/;

/** The ten digits of a mobile number, or null when it isn't one. */
export function mobileDigits(text: string): string | null {
  if (!/^\+?[\d\s()-]+$/.test(text.trim())) return null;
  const digits = text.replace(/\D/g, "");
  const local = digits.length === 13 && digits.startsWith("977") ? digits.slice(3) : digits;
  return MOBILE.test(local) ? local : null;
}

/** While typing: anything with "@" is an email, digits are a phone, the rest a username. */
export function detectIdentifier(text: string): IdentifierKind {
  const value = text.trim();
  if (value.includes("@")) return "email";
  return /^\+?[\d\s()-]{3,}$/.test(value) ? "phone" : "username";
}

/** The form identifiers are compared in. */
export function normalizeIdentifier(text: string, kind: IdentifierKind = detectIdentifier(text)): string {
  if (kind === "phone") return mobileDigits(text) ?? text.replace(/\D/g, "");
  return text.trim().toLowerCase();
}

/** "98XXXXX45" */
export function maskPhone(phone: string): string {
  const digits = mobileDigits(phone) ?? phone.replace(/\D/g, "");
  return digits.length < 4 ? "X".repeat(digits.length) : `${digits.slice(0, 2)}${"X".repeat(digits.length - 4)}${digits.slice(-2)}`;
}

/** "a•••@gmail.com" */
export function maskEmail(email: string): string {
  const [name, domain] = email.trim().split("@");
  return domain ? `${name.slice(0, 1)}•••@${domain}` : "•••";
}
