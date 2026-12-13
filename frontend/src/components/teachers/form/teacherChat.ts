/**
 * "Add with AI": the conversation behind the teacher assistant.
 *
 * Same shape as the student admission chat (components/students/admission/
 * admissionChat.ts) and built on its helpers, but asks for the teacher form's
 * fields: personal details, qualification, subjects & classes, salary,
 * documents and login. Pure: no React, no timers.
 */
import { ageOn, DONE, guessGender, isSkip, isUndo, KEEP, phoneDigits, stripLeadIn, tidyName, type Choice } from "@/components/students/admission/admissionChat";
import { normalizeDate } from "@/lib/studentImport";
import { DEPARTMENTS, DEPARTMENT_SUBJECTS, departmentName } from "@/lib/teachers";
import type { DepartmentId, SectionRef } from "@/types/teacher";

import type { TeacherFormValues } from "./teacherFormSchema";

export { DONE, isSkip, isUndo, KEEP };
export type { Choice };

export interface TeacherAssistantCtx {
  values: TeacherFormValues;
  /** Every class section, for the classes question. */
  sections: SectionRef[];
  /** Known first names, used to suggest a gender. */
  names: { boys: ReadonlySet<string>; girls: ReadonlySet<string> };
  today: Date;
}

export type TeacherAnswer = { ok: true; patch: Partial<TeacherFormValues>; ack?: string } | { ok: false; error: string };

export type TeacherQuestionKind = "text" | "tel" | "email" | "date" | "number" | "choice" | "photo" | "documents";

export interface TeacherQuestion {
  id: string;
  /** Short name, for the summary and "change …". */
  label: string;
  kind: TeacherQuestionKind;
  optional?: boolean | ((ctx: TeacherAssistantCtx) => boolean);
  /** Not relevant right now: don't ask. */
  skip?: (ctx: TeacherAssistantCtx) => boolean;
  /** The value already in the form, shown as "I have … Keep it?". */
  filled?: (ctx: TeacherAssistantCtx) => string | null;
  ask: (ctx: TeacherAssistantCtx) => string;
  placeholder?: string;
  choices?: (ctx: TeacherAssistantCtx) => Choice[];
  answer: (input: string, ctx: TeacherAssistantCtx) => TeacherAnswer;
  keep?: (ctx: TeacherAssistantCtx) => Partial<TeacherFormValues>;
}

/* ── Helpers ─────────────────────────────────────────────────────────── */

type Values = TeacherFormValues;
type Qual = Values["qualifications"][number];
type Job = Values["experience"][number];

const has = (v: string | undefined | null): v is string => !!v && v.trim() !== "";
const NAME_RE = /^[\p{L}][\p{L}\p{M} .'-]*$/u;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TITLE_RE = /^(dr|mr|mrs|ms|miss)\.?\s+/i;
const PHONE_ERROR = "That doesn't look like a Nepali mobile number. It should be 10 digits starting with 97 or 98.";

const TITLES: Values["title"][] = ["Mr.", "Ms.", "Mrs.", "Dr."];
const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const DEGREES = ["B.Ed.", "M.Ed.", "B.Sc.", "M.Sc.", "BA", "MA", "BBS", "MBS"];
const UNIVERSITIES = ["Tribhuvan University", "Kathmandu University", "Pokhara University", "Purbanchal University"];
const DESIGNATIONS = ["Teacher", "Senior Teacher", "Assistant Teacher", "Head of Department"];
const BANKS = ["Nabil Bank", "NIC Asia Bank", "Global IME Bank", "Himalayan Bank", "Rastriya Banijya Bank"];
const EMPLOYMENT: { label: string; value: Values["employmentType"] }[] = [
  { label: "Full-time", value: "full-time" },
  { label: "Part-time", value: "part-time" },
  { label: "Contract", value: "contract" },
];

const firstOf = (c: TeacherAssistantCtx) => (has(c.values.firstName) ? tidyName(c.values.firstName.split(/\s+/)[0]) : "the teacher");
const pronoun = (c: TeacherAssistantCtx) => (c.values.gender === "female" ? "her" : c.values.gender === "male" ? "his" : "their");
const chipList = (items: string[]) => items.map((v) => ({ label: v, value: v }));
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const rupees = (v: string) => `Rs ${Number(v).toLocaleString("en-IN")}`;

const filledText = (field: keyof Values) => (c: TeacherAssistantCtx) => {
  const v = c.values[field];
  return typeof v === "string" && has(v) ? v : null;
};

const textAnswer = (field: keyof Values, min = 2, tidy = false) => (input: string): TeacherAnswer => {
  const v = input.trim();
  return v.length >= min ? { ok: true, patch: { [field]: tidy ? tidyName(v) : v } } : { ok: false, error: "Could you type a little more?" };
};

const phoneAnswer = (input: string): TeacherAnswer => {
  const d = phoneDigits(input);
  return d ? { ok: true, patch: { phone: d } } : { ok: false, error: PHONE_ERROR };
};

/** "Dr. ram sharma" → title Dr., name Ram Sharma. */
function parseName(input: string): { ok: true; words: string[]; title?: Values["title"] } | { ok: false; error: string } {
  let v = stripLeadIn(input);
  const t = TITLE_RE.exec(v);
  let title: Values["title"] | undefined;
  if (t) {
    const k = t[1].toLowerCase();
    title = k === "dr" ? "Dr." : k === "mrs" ? "Mrs." : k === "mr" ? "Mr." : "Ms.";
    v = v.slice(t[0].length).trim();
  }
  if (v.length < 2) return { ok: false, error: "That looks too short for a name. Could you type it again?" };
  if (!NAME_RE.test(v)) return { ok: false, error: "Names can only have letters, spaces, dots and hyphens. Could you type it again?" };
  return { ok: true, words: tidyName(v).split(" "), title };
}

/** Money in rupees: "35000", "35,000", "Rs 35k" → "35000". */
export function parseAmount(input: string): string | null {
  const v = input.trim().toLowerCase().replace(/^(rs\.?|npr|रु)\s*/, "").replace(/[,\s]/g, "").replace(/\/-$/, "");
  const m = /^(\d+(?:\.\d+)?)(k|thousand|lakh|l)?$/.exec(v);
  if (!m) return null;
  const n = Number(m[1]) * (m[2] === "k" || m[2] === "thousand" ? 1_000 : m[2] === "lakh" || m[2] === "l" ? 100_000 : 1);
  return Number.isFinite(n) ? String(Math.round(n)) : null;
}

/* Qualification and experience: the assistant fills the first row. */
const qual0 = (c: TeacherAssistantCtx): Qual => c.values.qualifications[0] ?? { degree: "", institution: "", year: "", grade: "" };
const patchQual = (c: TeacherAssistantCtx, part: Partial<Qual>): Partial<Values> => ({ qualifications: [{ ...qual0(c), ...part }, ...c.values.qualifications.slice(1)] });
const job0 = (c: TeacherAssistantCtx): Job => c.values.experience[0] ?? { school: "", role: "Teacher", from: "", to: "" };
const patchJob = (c: TeacherAssistantCtx, part: Partial<Job>): Partial<Values> => ({ experience: [{ ...job0(c), ...part }, ...c.values.experience.slice(1)] });

/** Department from its id, name or one of its subjects. */
export function matchDepartment(input: string): DepartmentId | null {
  const v = input.trim().toLowerCase();
  const d = DEPARTMENTS.find((x) => x.id === v || x.name.toLowerCase() === v || x.short.toLowerCase() === v);
  if (d) return d.id;
  const bySubject = (Object.keys(DEPARTMENT_SUBJECTS) as DepartmentId[]).find((id) => DEPARTMENT_SUBJECTS[id].some((s) => s.toLowerCase() === v));
  return bySubject ?? null;
}

const splitList = (v: string) =>
  v
    .split(/\s*(?:,|&|\band\b|\+|;)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);

const classOrders = (c: TeacherAssistantCtx) => Array.from(new Set(c.sections.map((s) => s.classOrder))).sort((a, b) => a - b);
const sectionsIn = (c: TeacherAssistantCtx, order: number) => c.sections.filter((s) => s.classOrder === order);

/** "8A, 9B, class 10" → section ids. Unknown tokens come back separately. */
export function parseSections(input: string, sections: SectionRef[]): { ids: string[]; unknown: string[] } {
  const ids = new Set<string>();
  const unknown: string[] = [];
  for (const raw of splitList(input)) {
    const t = raw.toLowerCase().replace(/^(?:class|grade)\s*/, "").replace(/\s+/g, "");
    if (t.startsWith("@class:")) {
      const n = Number(t.slice(7));
      sections.filter((s) => s.classOrder === n).forEach((s) => ids.add(s.id));
      continue;
    }
    const exact = sections.find((s) => s.id === raw || s.short.toLowerCase() === t || s.label.toLowerCase().replace(/\s+/g, "") === raw.toLowerCase().replace(/\s+/g, ""));
    if (exact) {
      ids.add(exact.id);
      continue;
    }
    if (/^\d{1,2}$/.test(t)) {
      const all = sections.filter((s) => s.classOrder === Number(t));
      if (all.length) {
        all.forEach((s) => ids.add(s.id));
        continue;
      }
    }
    unknown.push(raw);
  }
  return { ids: [...ids].sort(), unknown };
}

const sectionLabels = (ids: string[], sections: SectionRef[]) =>
  sections
    .filter((s) => ids.includes(s.id))
    .map((s) => s.short)
    .join(", ");

/* ── The conversation ────────────────────────────────────────────────── */

export const TEACHER_QUESTIONS: TeacherQuestion[] = [
  /* Personal */
  {
    id: "name",
    label: "Full name",
    kind: "text",
    placeholder: "e.g. Sita Sharma",
    filled: (c) => (has(c.values.firstName) && has(c.values.lastName) ? tidyName(`${c.values.firstName} ${c.values.lastName}`) : null),
    ask: () => "Let's start with the teacher. What's their **full name**?",
    keep: (c) => ({ firstName: tidyName(c.values.firstName), lastName: tidyName(c.values.lastName) }),
    answer: (input) => {
      const p = parseName(input);
      if (!p.ok) return p;
      const [first, ...rest] = p.words;
      return { ok: true, patch: { firstName: first, lastName: rest.join(" "), ...(p.title ? { title: p.title } : {}) } };
    },
  },
  {
    id: "surname",
    label: "Surname",
    kind: "text",
    placeholder: "Surname",
    skip: (c) => !has(c.values.firstName) || has(c.values.lastName),
    ask: (c) => `And **${firstOf(c)}**'s surname?`,
    answer: (input) => {
      const p = parseName(input);
      return p.ok ? { ok: true, patch: { lastName: p.words.join(" ") } } : p;
    },
  },
  {
    id: "gender",
    label: "Gender",
    kind: "choice",
    ask: (c) => {
      const g = guessGender(c.values.firstName, c.names);
      return `Is **${firstOf(c)}** male or female?${g ? ` From the name I'd guess ${g === "Male" ? "male" : "female"}.` : ""}`;
    },
    choices: (c) => {
      const g = guessGender(c.values.firstName, c.names);
      return [
        { label: "Male", value: "male", recommended: g === "Male" },
        { label: "Female", value: "female", recommended: g === "Female" },
        { label: "Other", value: "other" },
      ];
    },
    answer: (input) => {
      const v = input.trim().toLowerCase();
      if (/^(m|male|man|he|him|sir)$/.test(v)) return { ok: true, patch: { gender: "male" } };
      if (/^(f|female|woman|she|her|madam|miss)$/.test(v)) return { ok: true, patch: { gender: "female" } };
      if (/^(o|other)$/.test(v)) return { ok: true, patch: { gender: "other" } };
      return { ok: false, error: "Please pick Male, Female or Other." };
    },
  },
  {
    id: "title",
    label: "Title",
    kind: "choice",
    ask: (c) => `How should we address ${firstOf(c)}?`,
    choices: (c) => {
      const rec = c.values.title === "Dr." || c.values.title === "Mrs." ? c.values.title : c.values.gender === "female" ? "Ms." : "Mr.";
      return TITLES.map((t) => ({ label: t, value: t, recommended: t === rec }));
    },
    answer: (input) => {
      const v = input.trim().toLowerCase().replace(/\.$/, "");
      const t = TITLES.find((x) => x.toLowerCase().replace(/\.$/, "") === v) ?? (v === "miss" ? "Ms." : v === "doctor" ? "Dr." : undefined);
      return t ? { ok: true, patch: { title: t } } : { ok: false, error: "Please pick Mr., Ms., Mrs. or Dr." };
    },
  },
  {
    id: "dob",
    label: "Date of birth",
    kind: "date",
    placeholder: "e.g. 1990-04-12 or 12/04/1990",
    filled: filledText("dateOfBirth"),
    ask: (c) => `When was ${firstOf(c)} born? Type the date or pick it from the calendar.`,
    answer: (input, c) => {
      const iso = normalizeDate(input);
      if (!iso) return { ok: false, error: "I couldn't read that date. Try 1990-04-12, 12/04/1990 or 12 Apr 1990." };
      const age = ageOn(iso, c.today);
      if (age === null || new Date(iso) >= c.today) return { ok: false, error: "The date of birth has to be in the past." };
      if (age < 18 || age > 70) return { ok: false, error: `That makes the teacher ${age} years old. Please check the year.` };
      return { ok: true, patch: { dateOfBirth: iso }, ack: `So ${firstOf(c)} is **${age} years** old.` };
    },
  },
  {
    id: "photo",
    label: "Photo",
    kind: "photo",
    optional: true,
    filled: (c) => (c.values.photo ? "a photo" : null),
    ask: (c) => `Do you have a photo of ${firstOf(c)}? Upload it and I'll help you crop it.`,
    answer: (input, c) => (input === DONE && c.values.photo ? { ok: true, patch: {} } : { ok: false, error: "Upload a photo, or skip it for now." }),
  },
  {
    id: "phone",
    label: "Phone",
    kind: "tel",
    placeholder: "98XXXXXXXX",
    filled: filledText("phone"),
    ask: (c) => `What's ${firstOf(c)}'s **mobile number**?`,
    answer: phoneAnswer,
  },
  {
    id: "email",
    label: "Email",
    kind: "email",
    placeholder: "name@example.com",
    filled: filledText("email"),
    ask: (c) => `And ${pronoun(c)} personal **email**?`,
    answer: (input) => (EMAIL_RE.test(input.trim()) ? { ok: true, patch: { email: input.trim().toLowerCase() } } : { ok: false, error: "That email doesn't look right. Could you check it?" }),
  },
  {
    id: "address",
    label: "Address",
    kind: "text",
    placeholder: "e.g. Baneshwor-10, Kathmandu",
    filled: filledText("address"),
    ask: (c) => `Where does ${firstOf(c)} live?`,
    answer: textAnswer("address", 3),
  },
  {
    id: "citizenship",
    label: "Citizenship no.",
    kind: "text",
    placeholder: "e.g. 27-01-75-01234",
    filled: filledText("citizenshipNo"),
    ask: () => "What's the **citizenship number**?",
    answer: (input) => {
      const v = input.trim().replace(/^(?:citizenship\s*(?:no\.?|number)?\s*(?:is|:)?\s*)/i, "");
      return /^[\p{L}\d][\p{L}\d\-/ ]{2,}$/u.test(v) ? { ok: true, patch: { citizenshipNo: v } } : { ok: false, error: "That doesn't look like a citizenship number. Try something like 27-01-75-01234." };
    },
  },
  {
    id: "blood",
    label: "Blood group",
    kind: "choice",
    optional: true,
    filled: filledText("bloodGroup"),
    ask: (c) => `${firstOf(c)}'s blood group, if you know it?`,
    choices: () => chipList(BLOOD),
    answer: (input) => {
      const v = input.trim().toUpperCase().replace(/\s+/g, "").replace(/(POSITIVE|POS|VE)$/, "+").replace(/(NEGATIVE|NEG)$/, "-");
      return BLOOD.includes(v) ? { ok: true, patch: { bloodGroup: v } } : { ok: false, error: "Pick one of the blood groups, or skip." };
    },
  },

  /* Qualification & experience */
  {
    id: "degree",
    label: "Highest degree",
    kind: "choice",
    placeholder: "Or type a degree, e.g. M.Sc. Physics",
    filled: (c) => (has(qual0(c).degree) ? qual0(c).degree : null),
    ask: (c) => `Now qualifications. What's ${firstOf(c)}'s **highest degree**?`,
    choices: () => chipList(DEGREES),
    answer: (input, c) => {
      const v = input.trim();
      return v.length >= 2 ? { ok: true, patch: patchQual(c, { degree: v }) } : { ok: false, error: "Could you type the degree, like M.Ed. or B.Sc.?" };
    },
  },
  {
    id: "institution",
    label: "University",
    kind: "choice",
    optional: true,
    placeholder: "Or type the university or college",
    skip: (c) => !has(qual0(c).degree),
    filled: (c) => (has(qual0(c).institution) ? qual0(c).institution : null),
    ask: (c) => `Which university was the ${qual0(c).degree} from?`,
    choices: () => chipList(UNIVERSITIES),
    answer: (input, c) => (input.trim().length >= 2 ? { ok: true, patch: patchQual(c, { institution: tidyName(input) }) } : { ok: false, error: "Could you type a little more?" }),
  },
  {
    id: "degreeYear",
    label: "Year completed",
    kind: "number",
    optional: true,
    placeholder: "e.g. 2014",
    skip: (c) => !has(qual0(c).degree),
    filled: (c) => (has(qual0(c).year) ? qual0(c).year : null),
    ask: () => "What year was it completed?",
    answer: (input, c) => {
      const v = input.trim();
      const y = Number(v);
      return /^(19|20)\d{2}$/.test(v) && y <= c.today.getFullYear() ? { ok: true, patch: patchQual(c, { year: v }) } : { ok: false, error: "Enter a year like 2014." };
    },
  },
  {
    id: "experienceYears",
    label: "Teaching experience",
    kind: "number",
    optional: true,
    placeholder: "Years, e.g. 6",
    filled: filledText("experienceYears"),
    ask: (c) => `How many **years of teaching** experience does ${firstOf(c)} have?`,
    choices: () => [{ label: "New teacher", value: "0" }],
    answer: (input) => {
      const m = /^(\d{1,2})(?:\s*(?:years?|yrs?))?$/i.exec(input.trim());
      return m && Number(m[1]) <= 50 ? { ok: true, patch: { experienceYears: String(Number(m[1])) } } : { ok: false, error: "Type a number of years, like 6." };
    },
  },
  {
    id: "previousSchool",
    label: "Previous school",
    kind: "text",
    optional: true,
    placeholder: "School name",
    skip: (c) => c.values.experienceYears === "0",
    filled: (c) => (has(job0(c).school) ? job0(c).school : null),
    ask: (c) => `Where did ${firstOf(c)} teach before?`,
    answer: (input, c) => (input.trim().length >= 2 ? { ok: true, patch: patchJob(c, { school: input.trim() }) } : { ok: false, error: "Could you type a little more?" }),
  },

  /* Subjects & classes */
  {
    id: "department",
    label: "Department",
    kind: "choice",
    placeholder: "Department or a subject",
    ask: (c) => `Which **department** will ${firstOf(c)} join?`,
    choices: (c) => DEPARTMENTS.map((d) => ({ label: d.name, value: d.id, recommended: d.id === c.values.department })),
    answer: (input, c) => {
      const d = matchDepartment(input);
      if (!d) return { ok: false, error: "I couldn't match that to a department. Pick one of the options." };
      return { ok: true, patch: d === c.values.department ? { department: d } : { department: d, subjects: [] } };
    },
  },
  {
    id: "subjects",
    label: "Subjects",
    kind: "choice",
    placeholder: "e.g. Physics, Chemistry",
    filled: (c) => (c.values.subjects.length ? c.values.subjects.join(", ") : null),
    ask: (c) => `Which **subjects** will ${firstOf(c)} teach? Pick one, or type several like ${DEPARTMENT_SUBJECTS[c.values.department].slice(0, 2).join(", ")}.`,
    choices: (c) => {
      const list = DEPARTMENT_SUBJECTS[c.values.department];
      return [...chipList(list), ...(list.length > 1 ? [{ label: "All of them", value: list.join(", ") }] : [])];
    },
    answer: (input, c) => {
      const list = DEPARTMENT_SUBJECTS[c.values.department];
      const picked: string[] = [];
      const unknown: string[] = [];
      for (const t of splitList(input)) {
        const s = list.find((x) => x.toLowerCase() === t.toLowerCase()) ?? (/^all( of them)?$/i.test(t) ? "*" : undefined);
        if (s === "*") picked.push(...list);
        else if (s) picked.push(s);
        else unknown.push(t);
      }
      if (!picked.length || unknown.length)
        return { ok: false, error: `${unknown.length ? `I don't have **${unknown.join(", ")}** in ${departmentName(c.values.department)}. ` : ""}Choose from ${list.join(", ")}.` };
      return { ok: true, patch: { subjects: Array.from(new Set(picked)) } };
    },
  },
  {
    id: "designation",
    label: "Designation",
    kind: "choice",
    placeholder: "Or type a designation",
    ask: () => "And the **designation**?",
    choices: (c) => DESIGNATIONS.map((d) => ({ label: d, value: d, recommended: d === (c.values.designation || "Teacher") })),
    answer: textAnswer("designation", 2, true),
  },
  {
    id: "classes",
    label: "Classes",
    kind: "choice",
    optional: true,
    placeholder: "e.g. 8A, 9B, 10",
    skip: (c) => c.sections.length === 0,
    filled: (c) => (c.values.sectionIds.length ? sectionLabels(c.values.sectionIds, c.sections) : null),
    ask: (c) => `Which **classes** will ${firstOf(c)} teach? Pick a class for all its sections, or type several like 8A, 9B, 10. You can also assign them later.`,
    choices: (c) =>
      classOrders(c).map((n) => ({
        label: `Class ${n}`,
        value: `@class:${n}`,
        hint: sectionsIn(c, n)
          .map((s) => s.section)
          .join(", "),
      })),
    answer: (input, c) => {
      const { ids, unknown } = parseSections(input, c.sections);
      if (unknown.length) return { ok: false, error: `I couldn't find **${unknown.join(", ")}**. Try a section like 8A, or a class number like 9.` };
      if (!ids.length) return { ok: false, error: "Pick at least one class, or skip for now." };
      return { ok: true, patch: { sectionIds: ids, classTeacherOf: ids.includes(c.values.classTeacherOf) ? c.values.classTeacherOf : "" }, ack: `Added **${sectionLabels(ids, c.sections)}**.` };
    },
  },
  {
    id: "classTeacher",
    label: "Class teacher of",
    kind: "choice",
    optional: true,
    skip: (c) => c.values.sectionIds.length === 0,
    ask: (c) => `Is ${firstOf(c)} a **class teacher** of one of these?`,
    choices: (c) => [
      ...c.sections.filter((s) => c.values.sectionIds.includes(s.id)).map((s) => ({ label: s.label, value: s.id, recommended: s.id === c.values.classTeacherOf })),
      { label: "Not a class teacher", value: "__none", recommended: !c.values.classTeacherOf },
    ],
    answer: (input, c) => {
      if (input === "__none" || /^(no|not|not a class teacher)$/i.test(input.trim())) return { ok: true, patch: { classTeacherOf: "" } };
      const { ids } = parseSections(input, c.sections.filter((s) => c.values.sectionIds.includes(s.id)));
      return ids.length === 1 ? { ok: true, patch: { classTeacherOf: ids[0] } } : { ok: false, error: "Pick one of the classes above." };
    },
  },

  /* Salary & contract */
  {
    id: "employment",
    label: "Employment type",
    kind: "choice",
    ask: () => "Now the contract. Is this a **full-time**, part-time or contract role?",
    choices: (c) => EMPLOYMENT.map((e) => ({ ...e, recommended: e.value === c.values.employmentType })),
    answer: (input) => {
      const v = input.trim().toLowerCase().replace(/\s+/g, "-");
      const e = EMPLOYMENT.find((x) => x.value === v || x.label.toLowerCase() === v.replace(/-/g, " ") || (v === "full" && x.value === "full-time") || (v === "part" && x.value === "part-time"));
      return e ? { ok: true, patch: { employmentType: e.value } } : { ok: false, error: "Please pick Full-time, Part-time or Contract." };
    },
  },
  {
    id: "joinedOn",
    label: "Joining date",
    kind: "date",
    placeholder: "Joining date",
    ask: (c) => `When does ${firstOf(c)} **join**?`,
    choices: (c) => {
      const today = isoDay(c.today);
      return [{ label: "Today", value: today, recommended: !has(c.values.joinedOn) || c.values.joinedOn === today }];
    },
    answer: (input, c) => {
      const v = input.trim().toLowerCase();
      const iso = v === "today" ? isoDay(c.today) : normalizeDate(input);
      return iso ? { ok: true, patch: { joinedOn: iso } } : { ok: false, error: "I couldn't read that date. Try 2026-12-09 or 09/12/2026." };
    },
  },
  {
    id: "contractEnd",
    label: "Contract ends",
    kind: "date",
    optional: true,
    placeholder: "Contract end date",
    skip: (c) => c.values.employmentType === "full-time",
    filled: filledText("contractEnd"),
    ask: () => "When does the **contract end**?",
    answer: (input, c) => {
      const iso = normalizeDate(input);
      if (!iso) return { ok: false, error: "I couldn't read that date. Try 2027-12-31 or 31/12/2027." };
      if (has(c.values.joinedOn) && iso <= c.values.joinedOn) return { ok: false, error: "The contract has to end after the joining date." };
      return { ok: true, patch: { contractEnd: iso } };
    },
  },
  {
    id: "salary",
    label: "Basic salary",
    kind: "number",
    placeholder: "Rs per month, e.g. 35000",
    filled: (c) => (has(c.values.basicSalary) ? rupees(c.values.basicSalary) : null),
    ask: (c) => `What's ${firstOf(c)}'s **basic salary** per month, in rupees?`,
    answer: (input) => {
      const a = parseAmount(input);
      return a && Number(a) > 0 ? { ok: true, patch: { basicSalary: a }, ack: `**${rupees(a)}** a month.` } : { ok: false, error: "Type an amount in rupees, like 35000 or 35k." };
    },
  },
  {
    id: "allowances",
    label: "Allowances",
    kind: "number",
    optional: true,
    placeholder: "Rs per month",
    filled: (c) => (has(c.values.allowances) ? rupees(c.values.allowances) : null),
    ask: () => "Any monthly **allowances**?",
    choices: () => [{ label: "No allowances", value: "0" }],
    answer: (input) => {
      const a = parseAmount(input);
      return a ? { ok: true, patch: { allowances: a === "0" ? "" : a } } : { ok: false, error: "Type an amount in rupees, or skip." };
    },
  },
  {
    id: "bank",
    label: "Bank",
    kind: "choice",
    optional: true,
    placeholder: "Or type the bank",
    filled: filledText("bankName"),
    ask: (c) => `Which **bank** should ${pronoun(c)} salary go to?`,
    choices: () => chipList(BANKS),
    answer: textAnswer("bankName", 2),
  },
  {
    id: "account",
    label: "Account no.",
    kind: "number",
    optional: true,
    placeholder: "Account number",
    skip: (c) => !has(c.values.bankName),
    filled: filledText("accountNo"),
    ask: (c) => `And the ${c.values.bankName} **account number**?`,
    answer: (input) => {
      const v = input.trim().replace(/[\s-]/g, "");
      return /^[A-Za-z0-9]{6,24}$/.test(v) ? { ok: true, patch: { accountNo: v } } : { ok: false, error: "That doesn't look like an account number. Check it, or skip." };
    },
  },
  {
    id: "pan",
    label: "PAN no.",
    kind: "number",
    optional: true,
    placeholder: "9 digits",
    filled: filledText("panNo"),
    ask: () => "A **PAN number** for tax?",
    answer: (input) => {
      const v = input.trim().replace(/[\s-]/g, "");
      return /^\d{9}$/.test(v) ? { ok: true, patch: { panNo: v } } : { ok: false, error: "PAN is 9 digits. Check it, or skip." };
    },
  },

  /* Documents & login */
  {
    id: "documents",
    label: "Documents",
    kind: "documents",
    optional: true,
    ask: () => "Nearly done: the **documents**. Upload what you have now: citizenship, teaching license, degree certificate or contract.",
    choices: (c) => (c.values.documents.length ? [{ label: `Done, ${c.values.documents.length} uploaded`, value: DONE, recommended: true }] : []),
    answer: (input, c) => (input === DONE && c.values.documents.length ? { ok: true, patch: {} } : { ok: false, error: "Upload at least one document, or skip for now." }),
  },
  {
    id: "sendLogin",
    label: "Send login details",
    kind: "choice",
    ask: (c) => `Last one. Should I send ${firstOf(c)} the login details by SMS and email?${has(c.values.loginEmail) ? ` They'll sign in as **${c.values.loginEmail}**.` : ""}`,
    choices: (c) => [
      { label: "Yes, send them", value: "yes", recommended: c.values.sendLoginDetails },
      { label: "No, not now", value: "no", recommended: !c.values.sendLoginDetails },
    ],
    answer: (input) => {
      const v = input.trim().toLowerCase();
      if (/^(y|yes|send|yes, send them)$/.test(v)) return { ok: true, patch: { sendLoginDetails: true } };
      if (/^(n|no|not now|no, not now)$/.test(v)) return { ok: true, patch: { sendLoginDetails: false } };
      return { ok: false, error: "Send the login details? Yes or no." };
    },
  },
];

export const isTeacherOptional = (q: TeacherQuestion, ctx: TeacherAssistantCtx) => (typeof q.optional === "function" ? q.optional(ctx) : !!q.optional);

/** The question text, or a "keep it?" confirmation when the form already has a value. */
export function teacherPromptFor(q: TeacherQuestion, ctx: TeacherAssistantCtx): string {
  const have = q.filled?.(ctx);
  if (!have) return q.ask(ctx);
  if (q.kind === "photo") return `There's already a photo of ${firstOf(ctx)}. Keep it, or upload a new one?`;
  return `For **${q.label.toLowerCase()}** I have **${have}** from the form. Keep it, or type a new one.`;
}

/** Quick replies: "Keep" first when the form already has a value. */
export function teacherChoicesFor(q: TeacherQuestion, ctx: TeacherAssistantCtx): Choice[] {
  const base = q.choices?.(ctx) ?? [];
  if (!q.filled?.(ctx)) return base;
  return [{ label: q.kind === "photo" ? "Keep this photo" : "Keep it", value: KEEP, recommended: true }, ...base.map((c) => ({ ...c, recommended: false }))];
}

export function teacherAnswerFor(q: TeacherQuestion, input: string, ctx: TeacherAssistantCtx): TeacherAnswer {
  if (input === KEEP) return { ok: true, patch: q.keep?.(ctx) ?? {} };
  return q.answer(input, ctx);
}

/** Next unanswered question that applies, from `from` and wrapping round; -1 when all done. */
export function teacherNextQuestion(ctx: TeacherAssistantCtx, from = 0, answered: ReadonlySet<string> = new Set()): number {
  const n = TEACHER_QUESTIONS.length;
  for (let k = 0; k < n; k++) {
    const i = (from + k) % n;
    const q = TEACHER_QUESTIONS[i];
    if (!answered.has(q.id) && !q.skip?.(ctx)) return i;
  }
  return -1;
}

export function teacherSuggestion(q: TeacherQuestion, ctx: TeacherAssistantCtx): Choice | undefined {
  return teacherChoicesFor(q, ctx).find((c) => c.recommended);
}

export const teacherApplicable = (ctx: TeacherAssistantCtx) => TEACHER_QUESTIONS.filter((q) => !q.skip?.(ctx));

/* ── Summary ─────────────────────────────────────────────────────────── */

export interface TeacherSummaryRow {
  q: string;
  label: string;
  value: string | null;
  required?: boolean;
  fields: (keyof TeacherFormValues)[];
}

/** What the live summary shows, grouped like the form. */
export function teacherSummaryGroups(ctx: TeacherAssistantCtx, fmtDate: (iso: string) => string = (d) => d): { title: string; rows: TeacherSummaryRow[] }[] {
  const v = ctx.values;
  const val = (x: string | undefined | null) => (has(x) ? x.trim() : null);
  const age = has(v.dateOfBirth) ? ageOn(v.dateOfBirth, ctx.today) : null;
  const q = qual0(ctx);
  const gender = v.gender === "male" ? "Male" : v.gender === "female" ? "Female" : "Other";
  const classTeacher = ctx.sections.find((s) => s.id === v.classTeacherOf)?.short;
  const employment = EMPLOYMENT.find((e) => e.value === v.employmentType)?.label ?? null;
  return [
    {
      title: "Personal",
      rows: [
        { q: "name", label: "Name", value: val([v.firstName, v.lastName].filter(has).join(" ")) && `${v.title} ${[v.firstName, v.lastName].filter(has).join(" ")}`, required: true, fields: ["firstName", "lastName"] },
        { q: "gender", label: "Gender", value: gender, required: true, fields: ["gender"] },
        { q: "dob", label: "Date of birth", value: has(v.dateOfBirth) ? `${fmtDate(v.dateOfBirth)}${age !== null ? ` (${age} yrs)` : ""}` : null, required: true, fields: ["dateOfBirth"] },
        { q: "photo", label: "Photo", value: v.photo ? "Uploaded" : null, fields: ["photo"] },
        { q: "phone", label: "Phone", value: val(v.phone), required: true, fields: ["phone"] },
        { q: "email", label: "Email", value: val(v.email), required: true, fields: ["email"] },
        { q: "address", label: "Address", value: val(v.address), required: true, fields: ["address"] },
        { q: "citizenship", label: "Citizenship no.", value: val(v.citizenshipNo), required: true, fields: ["citizenshipNo"] },
        { q: "blood", label: "Blood group", value: val(v.bloodGroup), fields: ["bloodGroup"] },
      ],
    },
    {
      title: "Qualification",
      rows: [
        { q: "degree", label: "Highest degree", value: has(q.degree) ? [q.degree, q.institution, q.year].filter(has).join(" · ") : null, required: true, fields: ["qualifications"] },
        { q: "experienceYears", label: "Experience", value: has(v.experienceYears) ? (v.experienceYears === "0" ? "New teacher" : `${v.experienceYears} yrs`) : null, fields: ["experienceYears"] },
        { q: "previousSchool", label: "Previous school", value: val(job0(ctx).school), fields: ["experience"] },
      ],
    },
    {
      title: "Subjects & classes",
      rows: [
        { q: "department", label: "Department", value: `${departmentName(v.department)}${has(v.designation) ? ` · ${v.designation}` : ""}`, required: true, fields: ["department", "designation"] },
        { q: "subjects", label: "Subjects", value: v.subjects.length ? v.subjects.join(", ") : null, required: true, fields: ["subjects"] },
        { q: "classes", label: "Classes", value: v.sectionIds.length ? `${sectionLabels(v.sectionIds, ctx.sections)}${classTeacher ? ` · class teacher of ${classTeacher}` : ""}` : null, fields: ["sectionIds", "classTeacherOf"] },
      ],
    },
    {
      title: "Salary & contract",
      rows: [
        { q: "employment", label: "Employment", value: employment && has(v.contractEnd) && v.employmentType !== "full-time" ? `${employment} · until ${fmtDate(v.contractEnd)}` : employment, required: true, fields: ["employmentType", "contractEnd"] },
        { q: "joinedOn", label: "Joins on", value: has(v.joinedOn) ? fmtDate(v.joinedOn) : null, required: true, fields: ["joinedOn"] },
        { q: "salary", label: "Basic salary", value: has(v.basicSalary) ? `${rupees(v.basicSalary)}${has(v.allowances) ? ` + ${rupees(v.allowances)}` : ""}` : null, required: true, fields: ["basicSalary", "allowances"] },
        { q: "bank", label: "Bank", value: has(v.bankName) ? [v.bankName, v.accountNo].filter(has).join(" · ") : null, fields: ["bankName", "accountNo"] },
        { q: "pan", label: "PAN no.", value: val(v.panNo), fields: ["panNo"] },
      ],
    },
    {
      title: "Documents & login",
      rows: [
        { q: "documents", label: "Documents", value: v.documents.length ? `${v.documents.length} uploaded` : null, fields: ["documents"] },
        { q: "sendLogin", label: "Login", value: has(v.loginEmail) ? `${v.loginEmail}${v.sendLoginDetails ? " · details sent" : ""}` : null, fields: ["loginEmail", "sendLoginDetails"] },
      ],
    },
  ];
}
