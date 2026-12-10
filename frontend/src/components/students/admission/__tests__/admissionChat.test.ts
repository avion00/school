import { describe, expect, it } from "vitest";

import { answerFor, choicesFor, guessGender, KEEP, nextQuestion, phoneDigits, promptFor, QUESTIONS, recommendedClass, stripLeadIn, suggestion, summaryGroups, type AssistantCtx } from "../admissionChat";
import { emptyStudentForm, type StudentFormValues } from "../studentFormSchema";

const classes = [
  { id: "c1", name: "Class 1", order: 1 },
  { id: "c4", name: "Class 4", order: 4 },
  { id: "c5", name: "Class 5", order: 5 },
  { id: "c6", name: "Class 6", order: 6 },
];
const sections = [
  { id: "s5a", name: "A", classId: "c5", className: "Class 5", free: 2 },
  { id: "s5b", name: "B", classId: "c5", className: "Class 5", free: 6 },
];

function ctx(values: Partial<StudentFormValues> = {}): AssistantCtx {
  return {
    values: { ...emptyStudentForm(), ...values },
    years: [{ id: "y1", name: "2025-26", isCurrent: true }],
    classes,
    sections,
    names: { boys: new Set(["Dipak"]), girls: new Set(["Sita"]) },
    today: new Date("2026-12-09T09:00:00"),
  };
}
const q = (id: string) => QUESTIONS.find((x) => x.id === id)!;

describe("admission chat", () => {
  it("splits a full name and asks for a missing surname", () => {
    expect(q("name").answer("his name is dipak thapa", ctx())).toEqual({ ok: true, patch: { firstName: "Dipak", lastName: "Thapa" } });
    const one = q("name").answer("dipak", ctx());
    expect(one).toEqual({ ok: true, patch: { firstName: "Dipak", lastName: "" } });
    expect(QUESTIONS[nextQuestion(ctx({ firstName: "Dipak" }), 0, new Set(["name"]))].id).toBe("surname");
    expect(q("name").answer("d1pak", ctx()).ok).toBe(false);
  });

  it("strips chatty lead-ins", () => {
    expect(stripLeadIn("It's Sita.")).toBe("Sita");
    expect(stripLeadIn("surname is Thapa")).toBe("Thapa");
  });

  it("suggests a gender from the name", () => {
    expect(guessGender("Dipak", ctx().names)).toBe("Male");
    expect(guessGender("Sita", ctx().names)).toBe("Female");
    expect(guessGender("Anjali", ctx().names)).toBe("Female");
    expect(suggestion(q("gender"), ctx({ firstName: "Sita" }))?.value).toBe("Female");
    expect(q("gender").answer("girl", ctx())).toEqual({ ok: true, patch: { gender: "Female" } });
  });

  it("reads dates and rejects impossible ages", () => {
    const r = q("dob").answer("12/04/2016", ctx({ firstName: "Dipak" }));
    expect(r).toMatchObject({ ok: true, patch: { dateOfBirth: "2016-04-12" } });
    expect(q("dob").answer("2030-01-01", ctx()).ok).toBe(false);
    expect(q("dob").answer("2025-01-01", ctx()).ok).toBe(false);
    expect(q("dob").answer("yesterday-ish", ctx()).ok).toBe(false);
  });

  it("recommends a class for the age and the emptiest section", () => {
    expect(recommendedClass(10, classes)?.name).toBe("Class 5");
    expect(recommendedClass(30, classes)).toBeUndefined();
    expect(suggestion(q("class"), ctx({ dateOfBirth: "2016-04-12" }))?.value).toBe("c5");
    expect(q("class").answer("5", ctx())).toMatchObject({ ok: true, patch: { classId: "c5" } });
    expect(suggestion(q("section"), ctx({ classId: "c5" }))?.value).toBe("s5b");
    expect(q("section").answer("a", ctx({ classId: "c5" }))).toEqual({ ok: true, patch: { sectionId: "s5a" } });
  });

  it("adds the family surname to a parent's first name", () => {
    const r = q("father").answer("ram", ctx({ lastName: "Thapa" }));
    expect(r).toMatchObject({ ok: true, patch: { fatherName: "Ram Thapa" } });
  });

  it("validates phones and offers a parent's number", () => {
    expect(phoneDigits("+977-981-234-5678")).toBe("9812345678");
    expect(phoneDigits("12345")).toBeNull();
    const c = ctx({ fatherName: "Ram Thapa", fatherPhone: "9812345678" });
    expect(suggestion(q("phone"), c)?.value).toBe("9812345678");
  });

  it("fills the emergency contact from a parent", () => {
    const c = ctx({ motherName: "Gita Thapa", motherPhone: "9801112222" });
    expect(q("emergency").answer("@mother", c)).toEqual({ ok: true, patch: { emergencyContactName: "Gita Thapa", emergencyContactPhone: "9801112222" } });
  });

  it("asks every question in turn, skipping only what doesn't apply", () => {
    const asked = new Set<string>();
    let i = nextQuestion(ctx(), 0, asked);
    while (i >= 0) {
      asked.add(QUESTIONS[i].id);
      i = nextQuestion(ctx(), i + 1, asked);
    }
    // No parent → guardian asked; no father → father's phone not asked; no address → "same address" not asked.
    expect(asked.has("guardian")).toBe(true);
    expect(asked.has("photo")).toBe(true);
    expect(asked.has("documents")).toBe(true);
    expect(asked.has("roll")).toBe(true);
    expect(asked.has("fatherPhone")).toBe(false);
    expect(asked.has("sameAddress")).toBe(false);
  });

  it("wraps round to questions left behind", () => {
    const answered = new Set(QUESTIONS.map((q) => q.id).filter((id) => id !== "name"));
    expect(QUESTIONS[nextQuestion(ctx(), 10, answered)].id).toBe("name");
    answered.add("name");
    expect(nextQuestion(ctx(), 0, answered)).toBe(-1);
  });

  it("confirms values the form already has", () => {
    const c = ctx({ email: "a@b.co" });
    const email = q("email");
    expect(promptFor(email, c)).toContain("a@b.co");
    expect(choicesFor(email, c)[0]).toMatchObject({ value: KEEP, recommended: true });
    expect(answerFor(email, KEEP, c)).toEqual({ ok: true, patch: {} });
    expect(answerFor(email, "bad", c).ok).toBe(false);
  });

  it("handles the permanent address and documents", () => {
    expect(q("sameAddress").answer("no", ctx({ currentAddress: "Kathmandu" }))).toMatchObject({ ok: true, patch: { sameAddress: false } });
    expect(q("documents").answer("__done", ctx()).ok).toBe(false);
    expect(q("documents").answer("__done", ctx({ documents: [{ kind: "Birth Certificate", fileName: "b.jpg", size: 1 }] })).ok).toBe(true);
  });

  it("summarises what is in and what is required", () => {
    const groups = summaryGroups(ctx({ firstName: "Dipak", lastName: "Thapa" }));
    const rows = groups.flatMap((g) => g.rows);
    expect(rows.find((r) => r.q === "name")?.value).toBe("Dipak Thapa");
    expect(rows.find((r) => r.q === "phone")).toMatchObject({ value: null, required: true });
  });
});
