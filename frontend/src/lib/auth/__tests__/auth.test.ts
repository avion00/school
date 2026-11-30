import { describe, expect, it } from "vitest";

import { DEFAULT_SECURITY_RULES } from "@/lib/access/security";
import { buildIndex, duplicates, isAvailable, resolveLogin } from "@/lib/auth/accounts";
import { NEW_FLOW, nextStep } from "@/lib/auth/flow";
import { detectIdentifier, maskEmail, maskPhone, mobileDigits, normalizeIdentifier } from "@/lib/auth/identifier";
import { attemptsLeft, clockText, isLockedOut, registerFailure, secondsLeft, UNLOCKED, type LockState } from "@/lib/auth/lockout";
import { checkOtp, createOtp, OTP_RESEND_MS, OTP_TTL_MS, resendInMs, type Otp } from "@/lib/auth/otp";
import { checkPassword, mockHash, ruleChecks, temporaryPassword } from "@/lib/auth/password";
import { buildSlips, credentialText, loginMessage, slipPages, type IssuedCredential } from "@/lib/auth/slips";
import { generatePlatformUsername, generateUsername, loginShort, schoolShort, transliterate, USERNAME_MAX, usernameProblem } from "@/lib/auth/username";

const rule = DEFAULT_SECURITY_RULES.password;

describe("identifier detection", () => {
  it("tells email, phone and username apart", () => {
    expect(detectIdentifier("a.b@school.edu.np")).toBe("email");
    expect(detectIdentifier("9841000001")).toBe("phone");
    expect(detectIdentifier("+977 984-1000001")).toBe("phone");
    expect(detectIdentifier("aarav.thapa.sun")).toBe("username");
    expect(detectIdentifier("sun.a20251032")).toBe("username");
  });

  it("normalises each form and masks contact details", () => {
    expect(mobileDigits("+977 9841000001")).toBe("9841000001");
    expect(mobileDigits("12345")).toBeNull();
    expect(mobileDigits("sun.9841000001")).toBeNull();
    expect(normalizeIdentifier("  Aarav.Thapa.SUN ")).toBe("aarav.thapa.sun");
    expect(maskPhone("+977 9841234545")).toBe("98XXXXXX45");
    expect(maskEmail("anita@gmail.com")).toBe("a•••@gmail.com");
  });
});

describe("username generation", () => {
  const make = (over: Partial<Parameters<typeof generateUsername>[0]>, taken: string[] = []) =>
    generateUsername({ name: "Aarav Thapa", school: "sun", type: "teacher", ...over }, new Set(taken));

  it("follows the formats", () => {
    expect(make({})).toBe("aarav.thapa.sun");
    expect(make({ type: "parent" })).toBe("aarav.thapa.p.sun");
    expect(make({ type: "student", studentStyle: "admission", admissionNo: "A2025-1032" })).toBe("sun.a20251032");
    expect(make({ type: "student", studentStyle: "admission", admissionNo: "" })).toBe("aarav.thapa.sun");
    expect(make({ name: "Dr. Ramesh Kumar Sharma" })).toBe("ramesh.sharma.sun");
    expect(schoolShort("SUN01")).toBe("sun");
  });

  it("keeps the school part of usernames unique between schools", () => {
    expect(loginShort("SUN01", ["HIM02"])).toBe("sun");
    expect(loginShort("SUN02", ["SUN01"])).toBe("sun02");
  });

  it("numbers clashes", () => {
    expect(make({}, ["aarav.thapa.sun"])).toBe("aarav.thapa2.sun");
    expect(make({}, ["aarav.thapa.sun", "aarav.thapa2.sun"])).toBe("aarav.thapa3.sun");
    expect(make({ type: "student", studentStyle: "admission", admissionNo: "A1" }, ["sun.a1"])).toBe("sun.a1.2");
    expect(generatePlatformUsername("Platform Owner", new Set(["platform.owner"]))).toBe("platform.owner2");
  });

  it("transliterates and strips to ASCII, and stays within the length", () => {
    expect(transliterate("राम")).toBe("ram");
    expect(make({ name: "सीता थापा" })).toBe("sita.thapa.sun");
    expect(make({ name: "José D'Souza" })).toBe("jose.dsouza.sun");
    const long = make({ name: "Bhubaneshwaranandaprasad Sharmapokhrelchhetri", type: "parent" });
    expect(long.length).toBeLessThanOrEqual(USERNAME_MAX);
    expect(long.endsWith(".p.sun")).toBe(true);
    expect(usernameProblem(long)).toBeNull();
  });

  it("validates what an admin types", () => {
    expect(usernameProblem("abc")).toMatch(/4–32/);
    expect(usernameProblem("Aarav.Thapa")).toMatch(/small letters/);
    expect(usernameProblem("aarav_thapa")).toMatch(/small letters/);
    expect(usernameProblem(".aarav")).toMatch(/dot/);
    expect(usernameProblem("9841000001")).toMatch(/letter/);
    expect(usernameProblem("aarav.sun", new Set(["aarav.sun"]))).toMatch(/taken/);
    expect(usernameProblem("aarav.sun")).toBeNull();
  });
});

describe("global credential index", () => {
  const index = buildIndex([
    { id: "a", username: "sita.thapa.sun", email: "sita@school.test", phone: "+977 9841000002" },
    { id: "b", username: "ram.rai.him", email: "ram@school.test", phone: "9800000777" },
    { id: "c", username: "gita.rai.eve", email: "RAM@school.test", phone: "+977 9800000777" },
  ]);

  it("finds one account by username, email or phone across schools", () => {
    expect(resolveLogin(index, "Sita.Thapa.Sun")).toMatchObject({ status: "found", accountId: "a" });
    expect(resolveLogin(index, "sita@school.test")).toMatchObject({ status: "found", accountId: "a" });
    expect(resolveLogin(index, "984-100-0002")).toMatchObject({ status: "found", accountId: "a" });
    expect(resolveLogin(index, "nobody.here")).toMatchObject({ status: "unknown" });
  });

  it("refuses a shared phone or email, while the username still works", () => {
    expect(resolveLogin(index, "9800000777")).toEqual({ status: "ambiguous", kind: "phone" });
    expect(resolveLogin(index, "ram@school.test")).toEqual({ status: "ambiguous", kind: "email" });
    expect(resolveLogin(index, "gita.rai.eve")).toMatchObject({ accountId: "c" });
  });

  it("checks uniqueness platform-wide", () => {
    expect(isAvailable(index, "username", "ram.rai.him")).toBe(false);
    expect(isAvailable(index, "username", "ram.rai.him", "b")).toBe(true);
    expect(isAvailable(index, "email", "Sita@School.test", "b")).toBe(false);
    expect(isAvailable(index, "username", "new.person")).toBe(true);
    expect(duplicates(index, "username")).toEqual([]);
    expect(duplicates(index, "phone")).toEqual(["9800000777"]);
  });
});

describe("passwords", () => {
  it("applies the school's rules", () => {
    expect(checkPassword("short", rule).length).toBeGreaterThan(0);
    expect(checkPassword("alllowercase1", rule)).toEqual(["Add a capital letter."]);
    expect(checkPassword("Aarav2025", rule, ["aarav"])).toEqual(["Don't use your name or username."]);
    expect(checkPassword("Brightday7", rule)).toEqual([]);
    expect(ruleChecks("Brightday7", rule).every((c) => c.met)).toBe(true);
  });

  it("makes readable temporary passwords that pass any rule", () => {
    expect(temporaryPassword("Sunrise", rule)).toMatch(/^Sun-\d{4}-[A-Z][a-z]+$/);
    const strict = { minLength: 20, requireUppercase: true, requireNumber: true, requireSymbol: true };
    for (let i = 0; i < 50; i++) expect(checkPassword(temporaryPassword("EVE", strict), strict)).toEqual([]);
    expect(new Set(Array.from({ length: 30 }, () => temporaryPassword("Sunrise", rule))).size).toBeGreaterThan(25);
  });

  it("hashes per account without keeping the password", () => {
    expect(mockHash("a", "Secret123")).toBe(mockHash("a", "Secret123"));
    expect(mockHash("a", "Secret123")).not.toBe(mockHash("b", "Secret123"));
    expect(mockHash("a", "Secret123")).not.toContain("Secret");
  });
});

describe("lockout", () => {
  const rules = { lockoutAttempts: 5, lockoutMinutes: 15 };
  const now = "2025-11-26T10:30:00";

  it("locks on the fifth wrong password and counts down", () => {
    let state: LockState & { justLocked?: boolean } = UNLOCKED;
    for (let i = 0; i < 4; i++) state = registerFailure(state, rules, now);
    expect(isLockedOut(state, now)).toBe(false);
    expect(attemptsLeft(state, 5)).toBe(1);
    state = registerFailure(state, rules, now);
    expect(state.justLocked).toBe(true);
    expect(secondsLeft(state, now)).toBe(900);
    expect(secondsLeft(state, "2025-11-26T10:44:00")).toBe(60);
    expect(clockText(65)).toBe("1:05");
    expect(secondsLeft(state, "2025-11-26T10:45:00")).toBe(0);
    // After the lock ends the count starts again.
    expect(registerFailure(state, rules, "2025-11-26T10:46:00").failedAttempts).toBe(1);
  });
});

describe("one-time codes", () => {
  const start = 1_000_000;
  const otp = () => createOtp(start, () => 42);

  it("is six digits for five minutes", () => {
    expect(otp()).toMatchObject({ code: "000042", expiresAt: start + OTP_TTL_MS, attemptsLeft: 3 });
    expect(checkOtp(otp(), "000042", start + OTP_TTL_MS - 1).ok).toBe(true);
    expect(checkOtp(otp(), "000042", start + OTP_TTL_MS)).toMatchObject({ ok: false, reason: "expired" });
  });

  it("allows three tries and works once", () => {
    let code: Otp = otp();
    for (const reason of ["wrong", "wrong", "used-up"]) {
      const result = checkOtp(code, "111111", start);
      expect(result).toMatchObject({ ok: false, reason });
      code = result.otp;
    }
    expect(checkOtp(code, "000042", start)).toMatchObject({ ok: false, reason: "used-up" });
    const right = checkOtp(otp(), "000042", start);
    expect(checkOtp(right.otp, "000042", start).ok).toBe(false);
    expect(resendInMs(otp(), start + 1000)).toBe(OTP_RESEND_MS - 1000);
  });
});

describe("first sign-in", () => {
  const rules = { twoStepRoles: ["principal"] };
  const account = { twoStep: false, mustChangePassword: true };

  it("forces a new password, then offers 2-step", () => {
    expect(nextStep(account, ["teacher"], rules, NEW_FLOW)).toBe("new-password");
    expect(nextStep(account, ["teacher"], rules, { ...NEW_FLOW, passwordSet: true })).toBe("offer-two-step");
    expect(nextStep(account, ["teacher"], rules, { verified: false, passwordSet: true, offered: true })).toBe("done");
  });

  it("asks for the code first where it is required, and doesn't offer it again", () => {
    expect(nextStep(account, ["principal"], rules, NEW_FLOW)).toBe("two-step");
    expect(nextStep(account, ["principal"], rules, { ...NEW_FLOW, verified: true, passwordSet: true })).toBe("done");
    expect(nextStep({ twoStep: false, mustChangePassword: false }, ["teacher"], rules, NEW_FLOW)).toBe("done");
    expect(nextStep({ twoStep: true, mustChangePassword: false }, ["teacher"], rules, NEW_FLOW)).toBe("two-step");
  });
});

describe("credential slips", () => {
  const credential: IssuedCredential = { accountId: "a", name: "Aarav Thapa", roleName: "Student", detail: "Class 8A", username: "aarav.thapa.sun", password: "Sun-4827-Kite", mustChangePassword: true };

  it("builds slips eight to a page, and never puts the password in a message", () => {
    const [slip] = buildSlips([credential], "Sunrise Academy", "https://sunrise.schoolos.com.np/");
    expect(slip.loginUrl).toBe("https://sunrise.schoolos.com.np/login");
    expect(slip.steps).toHaveLength(3);
    expect(credentialText(slip)).toContain("Sun-4827-Kite");
    expect(loginMessage(slip)).toContain("aarav.thapa.sun");
    expect(loginMessage(slip)).not.toContain("Sun-4827-Kite");
    expect(slipPages(Array.from({ length: 17 }, (_, i) => i)).map((p) => p.length)).toEqual([8, 8, 1]);
  });
});
