import { describe, expect, it } from "vitest";

import { resolveAudience, type Directory } from "@/lib/communication/audience";
import { fallbackDueAt, needsFallback, planChannels, releaseAt } from "@/lib/communication/channels";
import { holidayImpact, isWorkingDay, nextWorkingDay, workingDays } from "@/lib/communication/holidays";
import { countSms, smsCredits } from "@/lib/communication/sms";
import { bodyFor, extractVariables, renderTemplate, validateTemplate } from "@/lib/communication/templates";
import type { Contact } from "@/types/communication";

const contact = (over: Partial<Contact> & Pick<Contact, "id">): Contact => ({
  name: over.id, role: "parents", phone: "9800000000", email: null, hasApp: true, language: "en", optedOut: [], studentIds: [], detail: "", ...over,
});

describe("audience", () => {
  const dir: Directory = {
    contacts: [
      contact({ id: "p1", studentIds: ["s1", "s2"] }), // two children in Class 8
      contact({ id: "p2", studentIds: ["s3"] }),
      contact({ id: "p3", studentIds: ["s4"], optedOut: ["sms", "app"] }),
      contact({ id: "t1", role: "teachers" }),
    ],
    students: [
      { id: "s1", sectionId: "8A", grade: 8, hasDues: true, absentToday: false, route: null },
      { id: "s2", sectionId: "8B", grade: 8, hasDues: false, absentToday: true, route: null },
      { id: "s3", sectionId: "8A", grade: 8, hasDues: false, absentToday: false, route: "Route 3" },
      { id: "s4", sectionId: "9A", grade: 9, hasDues: true, absentToday: false, route: null },
    ],
  };

  it("counts a parent of several matching children once", () => {
    const r = resolveAudience({ rules: [{ kind: "class", role: "parents", grade: 8 }] }, dir);
    expect(r.contacts.map((c) => c.id).sort()).toEqual(["p1", "p2"]);
    expect(r.matched).toBe(3);
    expect(r.duplicates).toBe(1);
  });

  it("de-duplicates across overlapping rules", () => {
    const r = resolveAudience({ rules: [{ kind: "class", role: "parents", grade: 8 }, { kind: "has-dues" }, { kind: "role", role: "teachers" }] }, dir);
    expect(r.contacts.map((c) => c.id).sort()).toEqual(["p1", "p2", "p3", "t1"]);
  });

  it("leaves out people who opted out of every requested channel", () => {
    const r = resolveAudience({ rules: [{ kind: "has-dues" }] }, dir, ["sms", "app"]);
    expect(r.contacts.map((c) => c.id)).toEqual(["p1"]);
    expect(r.optedOut).toBe(1);
    expect(resolveAudience({ rules: [{ kind: "has-dues" }] }, dir, ["sms", "email"]).contacts).toHaveLength(2);
  });

  it("resolves absent-today and transport queries to parents", () => {
    expect(resolveAudience({ rules: [{ kind: "absent-today" }] }, dir).contacts.map((c) => c.id)).toEqual(["p1"]);
    expect(resolveAudience({ rules: [{ kind: "transport", route: "Route 3" }] }, dir).contacts.map((c) => c.id)).toEqual(["p2"]);
  });

  it("resolves parent groups (volunteers by skill, aid recipients) only when asked", () => {
    let reads = 0;
    const groups = () => {
      reads++;
      return { volunteers: ["p1", "p2"], "volunteers:Cooking": ["p2"], "aid-recipients": ["p3"] };
    };
    const withGroups: Directory = { ...dir, parentGroups: groups };
    resolveAudience({ rules: [{ kind: "has-dues" }] }, withGroups);
    expect(reads).toBe(0);
    expect(resolveAudience({ rules: [{ kind: "parent-group", group: "volunteers", skill: "Cooking" }] }, withGroups).contacts.map((c) => c.id)).toEqual(["p2"]);
    expect(resolveAudience({ rules: [{ kind: "parent-group", group: "volunteers" }, { kind: "parent-group", group: "aid-recipients" }] }, withGroups).contacts.map((c) => c.id)).toEqual(["p1", "p2", "p3"]);
    expect(resolveAudience({ rules: [{ kind: "parent-group", group: "appointments-tomorrow" }] }, withGroups).contacts).toHaveLength(0);
  });
});

describe("quiet hours", () => {
  it("holds an evening message until the morning", () => {
    expect(releaseAt("2025-11-26T22:15:00")).toEqual({ at: "2025-11-27T07:00:00", held: true });
  });
  it("holds an early-morning message until quiet hours end the same day", () => {
    expect(releaseAt("2025-11-27T05:30:00")).toEqual({ at: "2025-11-27T07:00:00", held: true });
  });
  it("sends daytime messages at once", () => {
    expect(releaseAt("2025-11-26T14:00:00")).toEqual({ at: "2025-11-26T14:00:00", held: false });
  });
  it("lets emergencies bypass quiet hours", () => {
    expect(releaseAt("2025-11-26T23:40:00", { emergency: true })).toEqual({ at: "2025-11-26T23:40:00", held: false });
  });
  it("supports a window that does not wrap midnight", () => {
    expect(releaseAt("2025-11-26T13:10:00", { quietHours: { from: "13:00", to: "14:00" } }).at).toBe("2025-11-26T14:00:00");
  });
});

describe("channels and fallback", () => {
  it("skips channels a person can't receive and substitutes SMS for a missing app", () => {
    const plan = planChannels(contact({ id: "x", hasApp: false }), ["app"]);
    expect(plan.channels).toEqual(["sms"]);
    expect(plan.substituted).toBe(true);
    const none = planChannels(contact({ id: "y", hasApp: false, phone: null }), ["app", "email"]);
    expect(none.channels).toEqual([]);
    expect(none.skipped.map((s) => s.reason)).toEqual(["no-app", "no-email"]);
  });

  it("is due N hours after sending and only while unread", () => {
    expect(fallbackDueAt("2025-11-26T09:20:00", 2)).toBe("2025-11-26T11:20:00");
    expect(needsFallback("delivered", "2025-11-26T09:20:00", 2, "2025-11-26T11:19:00")).toBe(false);
    expect(needsFallback("delivered", "2025-11-26T09:20:00", 2, "2025-11-26T11:20:00")).toBe(true);
    expect(needsFallback("read", "2025-11-26T09:20:00", 2, "2025-11-26T13:00:00")).toBe(false);
    expect(needsFallback("delivered", "2025-11-26T09:20:00", null, "2025-11-27T09:00:00")).toBe(false);
  });

  it("waits for quiet hours to end when the fallback falls in them", () => {
    expect(fallbackDueAt("2025-11-26T20:00:00", 2)).toBe("2025-11-27T07:00:00");
    expect(needsFallback("delivered", "2025-11-26T20:00:00", 2, "2025-11-26T22:30:00")).toBe(false);
  });
});

describe("SMS segments", () => {
  it("counts GSM-7 English: 160 in one part, 153 per part after", () => {
    expect(countSms("a".repeat(160))).toMatchObject({ encoding: "gsm7", segments: 1 });
    expect(countSms("a".repeat(161))).toMatchObject({ segments: 2, perSegment: 153 });
    expect(countSms("a".repeat(306)).segments).toBe(2);
    expect(countSms("a".repeat(307)).segments).toBe(3);
    expect(countSms("").segments).toBe(0);
  });
  it("counts extension characters twice", () => {
    expect(countSms("{".repeat(80)).segments).toBe(1);
    expect(countSms("{".repeat(81)).segments).toBe(2);
  });
  it("counts Devanagari as Unicode: 70 in one part, 67 per part after", () => {
    const ne = "नमस्ते";
    expect(countSms(ne)).toMatchObject({ encoding: "unicode", segments: 1 });
    expect(countSms("क".repeat(70)).segments).toBe(1);
    expect(countSms("क".repeat(71)).segments).toBe(2);
    expect(countSms("क".repeat(134)).segments).toBe(2);
    expect(countSms("क".repeat(135)).segments).toBe(3);
    // One Devanagari letter turns the whole English text into Unicode.
    expect(countSms(`${"a".repeat(100)}क`)).toMatchObject({ encoding: "unicode", segments: 2 });
  });
  it("charges one credit per part per recipient", () => {
    expect(smsCredits("a".repeat(200), 268)).toBe(536);
  });
});

describe("templates", () => {
  const body = "Dear Parent, {student_name} from Class {class} was absent on {date}.";
  it("finds variables", () => {
    expect(extractVariables(body)).toEqual(["student_name", "class", "date"]);
  });
  it("reports missing and unknown variables", () => {
    const check = validateTemplate(body, { student_name: "Aarav", class: "8A" });
    expect(check.missing).toEqual(["date"]);
    expect(check.ok).toBe(false);
    expect(validateTemplate("Hi {studnt_name}", {}).unknown).toEqual(["studnt_name"]);
    expect(validateTemplate("Hi {student_name", {}).malformed).toBe(true);
    expect(validateTemplate(body, { student_name: "Aarav", class: "8A", date: "26 Nov" }).ok).toBe(true);
  });
  it("renders values and keeps unfilled ones visible", () => {
    expect(renderTemplate(body, { student_name: "Aarav", class: "8A" })).toBe("Dear Parent, Aarav from Class 8A was absent on {date}.");
  });
  it("picks the language, falling back to English", () => {
    expect(bodyFor({ body: { en: "Hi", ne: "नमस्ते" } }, "ne")).toEqual({ body: "नमस्ते", language: "ne", fallback: false });
    expect(bodyFor({ body: { en: "Hi" } }, "ne")).toEqual({ body: "Hi", language: "en", fallback: true });
  });
});

describe("working days", () => {
  const holidays = [
    { from: "2025-12-25", to: "2025-12-25" },
    { from: "2025-12-20", to: "2026-01-04" },
  ];
  it("skips Saturdays and holidays", () => {
    expect(isWorkingDay("2025-11-29", holidays)).toBe(false); // Saturday
    expect(isWorkingDay("2025-11-30", holidays)).toBe(true); // Sunday is a school day
    expect(isWorkingDay("2025-12-25", holidays)).toBe(false);
    expect(workingDays("2025-11-23", "2025-11-29", holidays)).toHaveLength(6);
    expect(workingDays("2025-12-18", "2026-01-06", holidays)).toEqual(["2025-12-18", "2025-12-19", "2026-01-05", "2026-01-06"]);
  });
  it("finds the next working day", () => {
    expect(nextWorkingDay("2025-11-26", holidays)).toBe("2025-11-26");
    expect(nextWorkingDay("2025-12-20", holidays)).toBe("2026-01-05");
    expect(nextWorkingDay("2025-12-06", [])).toBe("2025-12-07"); // Saturday → Sunday
  });
  it("summarises a new holiday's impact", () => {
    const impact = holidayImpact({
      holiday: { from: "2025-12-10", to: "2025-12-10", appliesTo: "all" },
      existing: holidays,
      feeDueDates: ["2025-12-10", "2025-12-10", "2025-12-15"],
      examDates: ["2025-12-10", "2025-12-11"],
      eventDates: [{ start: "2025-12-08", end: "2025-12-18" }],
    });
    expect(impact).toEqual({ schoolDays: 1, timetableDays: 1, feeDueDates: 2, feeMovesTo: "2025-12-11", exams: 1, events: 1 });
  });
});
