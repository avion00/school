/** One-time codes (mock): six digits, five minutes, three tries. Pure: time is passed in. */
import { secureRandom, type Random } from "./password";

export const OTP_DIGITS = 6;
export const OTP_TTL_MS = 5 * 60_000;
export const OTP_ATTEMPTS = 3;
/** How soon another code may be asked for. */
export const OTP_RESEND_MS = 30_000;

export interface Otp {
  code: string;
  expiresAt: number;
  attemptsLeft: number;
  sentAt: number;
}

/** `rules`: the platform's code expiry and attempts (Platform Settings → Security Rules). */
export function createOtp(now: number, random: Random = secureRandom, rules: { ttlMs?: number; attempts?: number } = {}): Otp {
  const code = String(random(10 ** OTP_DIGITS)).padStart(OTP_DIGITS, "0");
  return { code, expiresAt: now + (rules.ttlMs ?? OTP_TTL_MS), attemptsLeft: rules.attempts ?? OTP_ATTEMPTS, sentAt: now };
}

export type OtpCheck = { ok: true; otp: Otp } | { ok: false; otp: Otp; reason: "wrong" | "expired" | "used-up" };

/** Checks a code. A right code is used up: it can't work twice. */
export function checkOtp(otp: Otp, entered: string, now: number): OtpCheck {
  if (otp.attemptsLeft <= 0) return { ok: false, otp, reason: "used-up" };
  if (now >= otp.expiresAt) return { ok: false, otp, reason: "expired" };
  if (entered === otp.code) return { ok: true, otp: { ...otp, attemptsLeft: 0 } };
  const next = { ...otp, attemptsLeft: otp.attemptsLeft - 1 };
  return { ok: false, otp: next, reason: next.attemptsLeft ? "wrong" : "used-up" };
}

export const resendInMs = (otp: Pick<Otp, "sentAt">, now: number) => Math.max(0, otp.sentAt + OTP_RESEND_MS - now);

export function otpMessage(result: Extract<OtpCheck, { ok: false }>): string {
  if (result.reason === "expired") return "That code has expired. Ask for a new one.";
  if (result.reason === "used-up") return "Too many wrong codes. Ask for a new one.";
  const n = result.otp.attemptsLeft;
  return `That code isn't right. ${n} ${n === 1 ? "try" : "tries"} left.`;
}
