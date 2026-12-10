/**
 * Nepal phone numbers. Mobiles are 10 digits starting 97 or 98 (NTC, Ncell,
 * Smart); landlines are an area code (01 Kathmandu, 061 Pokhara…) plus 6–7
 * digits. Stored as +977 followed by the national number, no spaces.
 */

const digitsOnly = (raw: string) => raw.replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d))).replace(/\D/g, "");

/** The national number (no country code, no leading 0 kept for landlines), or null. */
function national(raw: string): string | null {
  let d = digitsOnly(raw ?? "");
  if (!d) return null;
  if (d.startsWith("00977")) d = d.slice(5);
  else if (d.startsWith("977") && d.length > 10) d = d.slice(3);
  return d;
}

export function isMobile(raw: string): boolean {
  const d = national(raw);
  return Boolean(d && /^9[78]\d{8}$/.test(d));
}

export function isLandline(raw: string): boolean {
  const d = national(raw);
  return Boolean(d && /^0?[1-9]\d{6,8}$/.test(d) && !/^9[78]/.test(d));
}

/** "+977 984-1234567", "9841234567", "00977…" → "+9779841234567"; null when not a Nepali number. */
export function normalizeNpPhone(raw: string): string | null {
  const d = national(raw);
  if (!d) return null;
  if (/^9[78]\d{8}$/.test(d)) return `+977${d}`;
  if (/^0?[1-9]\d{6,8}$/.test(d)) return `+977${d.replace(/^0/, "")}`;
  return null;
}

/** Why a number isn't accepted, in plain words; null when it's fine. */
export function phoneProblem(raw: string): string | null {
  const d = national(raw);
  if (!d) return "Enter a phone number.";
  if (/^9/.test(d) && !/^9[78]/.test(d)) return "Mobile numbers start with 97 or 98.";
  if (/^9[78]/.test(d) && d.length !== 10) return "Mobile numbers have 10 digits.";
  return normalizeNpPhone(raw) ? null : "This doesn't look like a Nepali phone number.";
}

/** "+9779841234567" → "984-1234567" for display. */
export function formatNpPhone(e164: string): string {
  const d = national(e164);
  if (!d) return e164;
  return /^9[78]\d{8}$/.test(d) ? `${d.slice(0, 3)}-${d.slice(3)}` : `0${d.slice(0, d.length - 6)}-${d.slice(-6)}`;
}
