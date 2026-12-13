import { describe, expect, it } from "vitest";

import type { SectionRef } from "@/types/teacher";

import { KEEP, matchDepartment, parseAmount, parseSections, TEACHER_QUESTIONS, teacherAnswerFor, teacherNextQuestion, teacherSummaryGroups, type TeacherAssistantCtx } from "../teacherChat";
import { emptyTeacherForm, type TeacherFormValues } from "../teacherFormSchema";

const sec = (classOrder: number, section: string): SectionRef => ({
  id: `s${classOrder}${section}`,
  className: `Class ${classOrder}`,
  section,
  short: `${classOrder}${section}`,
  label: `Class ${classOrder}${section}`,
  classOrder,
  students: 30,
});
const sections = [sec(8, "A"), sec(8, "B"), sec(9, "A")];

function ctx(values: Partial<TeacherFormValues> = {}): TeacherAssistantCtx {
  return { values: { ...emptyTeacherForm(), ...values }, sections, names: { boys: new Set(["Ram"]), girls: new Set(["Sita"]) }, today: new Date("2026-12-11T09:00:00") };
}
const q = (id: string) => TEACHER_QUESTIONS.find((x) => x.id === id)!;

describe("teacher chat", () => {
  it("splits a name and picks up a title", () => {
    const r = teacherAnswerFor(q("name"), "Dr. sita sharma", ctx());
    expect(r).toEqual({ ok: true, patch: { firstName: "Sita", lastName: "Sharma", title: "Dr." } });
  });

  it("asks for a surname only when it's missing", () => {
    expect(q("surname").skip!(ctx({ firstName: "Sita" }))).toBe(false);
    expect(q("surname").skip!(ctx({ firstName: "Sita", lastName: "Sharma" }))).toBe(true);
  });

  it("checks a teacher's age", () => {
    expect(teacherAnswerFor(q("dob"), "2015-01-01", ctx()).ok).toBe(false);
    expect(teacherAnswerFor(q("dob"), "1990-04-12", ctx()).ok).toBe(true);
  });

  it("reads amounts", () => {
    expect(parseAmount("35,000")).toBe("35000");
    expect(parseAmount("Rs 35k")).toBe("35000");
    expect(parseAmount("1.2 lakh")).toBe("120000");
    expect(parseAmount("abc")).toBeNull();
  });

  it("matches a department by name or subject and clears subjects on change", () => {
    expect(matchDepartment("Maths")).toBeNull();
    expect(matchDepartment("Mathematics")).toBe("mathematics");
    expect(matchDepartment("physics")).toBe("science");
    expect(teacherAnswerFor(q("department"), "english", ctx({ subjects: ["Physics"] }))).toEqual({ ok: true, patch: { department: "english", subjects: [] } });
  });

  it("takes several subjects from the department", () => {
    expect(teacherAnswerFor(q("subjects"), "physics, chemistry", ctx())).toEqual({ ok: true, patch: { subjects: ["Physics", "Chemistry"] } });
    expect(teacherAnswerFor(q("subjects"), "History", ctx()).ok).toBe(false);
  });

  it("parses classes and whole-class picks", () => {
    expect(parseSections("8a, 9", sections)).toEqual({ ids: ["s8A", "s9A"], unknown: [] });
    expect(parseSections("@class:8", sections).ids).toEqual(["s8A", "s8B"]);
    expect(parseSections("12C", sections).unknown).toEqual(["12C"]);
  });

  it("skips contract end for full-time and the class teacher without classes", () => {
    const c = ctx();
    expect(q("contractEnd").skip!(c)).toBe(true);
    expect(q("classTeacher").skip!(c)).toBe(true);
    expect(q("contractEnd").skip!(ctx({ employmentType: "contract" }))).toBe(false);
  });

  it("keeps a value already in the form", () => {
    expect(teacherAnswerFor(q("phone"), KEEP, ctx({ phone: "9812345678" }))).toEqual({ ok: true, patch: {} });
  });

  it("starts with the name and lists required rows in the summary", () => {
    expect(TEACHER_QUESTIONS[teacherNextQuestion(ctx())].id).toBe("name");
    const rows = teacherSummaryGroups(ctx()).flatMap((g) => g.rows);
    expect(rows.find((r) => r.q === "salary")?.required).toBe(true);
  });
});
