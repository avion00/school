/**
 * "Admit with AI": the conversation behind the admission assistant.
 *
 * It walks through every field of the admission form. Each question reads
 * the form values, offers quick replies (one recommended) and turns a typed
 * or picked answer into a patch for the form. A field that already has a
 * value is confirmed ("Keep it?") rather than asked from scratch. Pure: no
 * React, no timers. Swap `answer` for a model call later; the shape stays.
 */
import { normalizeDate, normalizePhone } from "@/lib/studentImport";
import type { ClassOption, SectionOption, YearOption } from "@/types/student";

import type { StudentFormValues } from "./studentFormSchema";

export interface AssistantCtx {
  values: StudentFormValues;
  years: YearOption[];
  classes: ClassOption[];
  /** Sections with seats left, when known. */
  sections: (SectionOption & { free?: number })[];
  /** Known first names, used to suggest a gender. */
  names: { boys: ReadonlySet<string>; girls: ReadonlySet<string> };
  today: Date;
}

export interface Choice {
  label: string;
  value: string;
  hint?: string;
  recommended?: boolean;
}

export type Answer = { ok: true; patch: Partial<StudentFormValues>; ack?: string } | { ok: false; error: string };

export type QuestionKind = "text" | "tel" | "email" | "date" | "number" | "choice" | "photo" | "documents";

export interface AssistantQuestion {
  id: string;
  /** Short name, for the summary and "let's change …". */
  label: string;
  kind: QuestionKind;
  /** Can be skipped. */
  optional?: boolean | ((ctx: AssistantCtx) => boolean);
  /** Not relevant right now (e.g. father's phone without a father): don't ask. */
  skip?: (ctx: AssistantCtx) => boolean;
  /** The value already in the form, shown as "I have … Keep it?". */
  filled?: (ctx: AssistantCtx) => string | null;
  ask: (ctx: AssistantCtx) => string;
  placeholder?: string;
  choices?: (ctx: AssistantCtx) => Choice[];
  answer: (input: string, ctx: AssistantCtx) => Answer;
  /** Patch applied when the user keeps the value already in the form (e.g. tidy its capitals). */
  keep?: (ctx: AssistantCtx) => Partial<StudentFormValues>;
}

/** Quick-reply values with a special meaning. */
export const KEEP = "__keep";
export const DONE = "__done";

/* ── Helpers ─────────────────────────────────────────────────────────── */

const has = (v: string | undefined | null): v is string => !!v && v.trim() !== "";
const NAME_RE = /^[\p{L}][\p{L}\p{M} .'-]*$/u;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_ERROR = "That doesn't look like a Nepali mobile number. It should be 10 digits starting with 97 or 98.";

/** "dipak  thapa" → "Dipak Thapa". */
export function tidyName(v: string): string {
  return v
    .trim()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(" ");
}

/** Drops chatty lead-ins: "his name is dipak" → "dipak". */
export function stripLeadIn(v: string): string {
  return v
    .trim()
    .replace(/^(?:(?:his|her|the|student'?s?|my)\s+)?(?:full\s+)?(?:name|surname)\s+(?:is|=|:)\s*/i, "")
    .replace(/^(?:it'?s|it is|he is|she is|he'?s|she'?s|i am|i'm|they are|they're)\s+/i, "")
    .replace(/[.!]+$/, "")
    .trim();
}

function parseName(input: string): { ok: true; words: string[] } | { ok: false; error: string } {
  const v = stripLeadIn(input);
  if (v.length < 2) return { ok: false, error: "That looks too short for a name. Could you type it again?" };
  if (!NAME_RE.test(v)) return { ok: false, error: "Names can only have letters, spaces, dots and hyphens. Could you type it again?" };
  return { ok: true, words: tidyName(v).split(" ") };
}

/** Only the first name given: add the family's surname, if we know it. */
function withSurname(words: string[], surname: string): { name: string; added: boolean } {
  if (words.length === 1 && has(surname)) return { name: `${words[0]} ${surname.trim()}`, added: true };
  return { name: words.join(" "), added: false };
}

/** 10-digit Nepali mobile, or null. */
export function phoneDigits(input: string): string | null {
  const n = normalizePhone(input.replace(/[^\d+]/g, ""));
  return n ? n.replace(/^\+977\s*/, "") : null;
}

/** Best guess from known names, then from common endings. */
export function guessGender(first: string, names: AssistantCtx["names"]): "Male" | "Female" | null {
  const n = tidyName(first.split(/\s+/)[0] ?? "");
  if (!n) return null;
  if (names.girls.has(n)) return "Female";
  if (names.boys.has(n)) return "Male";
  const lower = n.toLowerCase();
  if (/(ika|ita|isha|ina|ani|ini|iya|shree|maya|kumari|devi|ya|i|ee)$/.test(lower)) return "Female";
  if (/(esh|ant|ash|av|raj|endra|it|an|ak|ek|ik|al|ar|am|ir|ul|ush|ish|ap|in|on|ad|aj|ndu|bahadur)$/.test(lower)) return "Male";
  return null;
}

export function ageOn(dob: string, today: Date): number | null {
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  let age = today.getFullYear() - d.getFullYear();
  if (today.getMonth() < d.getMonth() || (today.getMonth() === d.getMonth() && today.getDate() < d.getDate())) age--;
  return age;
}

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const classNumber = (name: string): number | null => {
  const m = /(\d+)/.exec(name);
  if (m) return Number(m[1]);
  const l = name.toLowerCase();
  if (/nursery|playgroup|pre-?k/.test(l)) return -2;
  if (/lkg|lower/.test(l)) return -1;
  if (/ukg|upper|kg/.test(l)) return 0;
  return null;
};

/** Grade for an age in Nepal: Class 1 at about six. */
export function recommendedClass(age: number | null, classes: ClassOption[]): ClassOption | undefined {
  if (age === null) return undefined;
  const want = age - 5;
  let best: ClassOption | undefined;
  let gap = Infinity;
  for (const c of classes) {
    const n = classNumber(c.name);
    if (n === null) continue;
    const g = Math.abs(n - want);
    if (g < gap) [best, gap] = [c, g];
  }
  return gap <= 1 ? best : undefined;
}

function matchClass(input: string, classes: ClassOption[]): ClassOption | undefined {
  const v = input.trim().toLowerCase().replace(/^(?:class|grade)\s*/, "");
  const exact = classes.find((c) => c.name.toLowerCase() === input.trim().toLowerCase() || c.id === input);
  if (exact) return exact;
  const n = /^\d+$/.test(v) ? Number(v) : null;
  if (n !== null) return classes.find((c) => classNumber(c.name) === n);
  return classes.find((c) => c.name.toLowerCase().replace(/^(?:class|grade)\s*/, "") === v);
}

const sectionsOf = (ctx: AssistantCtx) => ctx.sections.filter((s) => s.classId === ctx.values.classId);

function emptiestSection(ctx: AssistantCtx) {
  const withSeats = sectionsOf(ctx).filter((s) => s.free === undefined || s.free > 0);
  return [...withSeats].sort((a, b) => (b.free ?? 0) - (a.free ?? 0))[0];
}

const firstOf = (ctx: AssistantCtx) => (has(ctx.values.firstName) ? tidyName(ctx.values.firstName.split(/\s+/)[0]) : "the student");
const firstWord = (v: string) => tidyName(v.trim().split(/\s+/)[0] ?? "");
const pronoun = (ctx: AssistantCtx) => (ctx.values.gender === "Female" ? "her" : ctx.values.gender === "Male" ? "his" : "their");

type Contact = { key: "father" | "mother" | "guardian"; label: string; name: string; phone: string };
function contacts(v: StudentFormValues): Contact[] {
  const list: Contact[] = [];
  if (has(v.fatherName)) list.push({ key: "father", label: "Father", name: v.fatherName, phone: v.fatherPhone });
  if (has(v.motherName)) list.push({ key: "mother", label: "Mother", name: v.motherName, phone: v.motherPhone });
  if (has(v.guardianName)) list.push({ key: "guardian", label: v.guardianRelation || "Guardian", name: v.guardianName, phone: v.guardianPhone });
  return list;
}

const phoneAnswer = (field: keyof StudentFormValues) => (input: string): Answer => {
  const d = phoneDigits(input);
  return d ? { ok: true, patch: { [field]: d } } : { ok: false, error: PHONE_ERROR };
};

const nameAnswer = (field: "fatherName" | "motherName" | "guardianName" | "emergencyContactName") => (input: string, ctx: AssistantCtx): Answer => {
  const p = parseName(input);
  if (!p.ok) return p;
  const { name, added } = field === "emergencyContactName" ? { name: p.words.join(" "), added: false } : withSurname(p.words, ctx.values.lastName);
  return { ok: true, patch: { [field]: name }, ack: added ? `Saved as **${name}**. Type the full name if the surname is different.` : undefined };
};

const textAnswer = (field: keyof StudentFormValues, min = 2, tidy = false) => (input: string): Answer => {
  const v = input.trim();
  return v.length >= min ? { ok: true, patch: { [field]: tidy ? tidyName(v) : v } } : { ok: false, error: "Could you type a little more?" };
};

const filledText = (field: keyof StudentFormValues) => (c: AssistantCtx) => {
  const v = c.values[field];
  return typeof v === "string" && has(v) ? v : null;
};

const chipList = (items: string[]) => items.map((v) => ({ label: v, value: v }));

const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const RELIGIONS = ["Hindu", "Buddhist", "Muslim", "Christian", "Kirat", "Other"];
const NATIONALITIES = ["Nepali", "Indian", "Other"];
const RELATIONS = ["Grandfather", "Grandmother", "Uncle", "Aunt", "Brother", "Sister", "Other"];
const OCCUPATIONS = ["Business", "Farmer", "Teacher", "Government service", "Foreign employment", "Private job"];
const MOTHER_OCCUPATIONS = ["Homemaker", "Business", "Teacher", "Farmer", "Government service", "Private job"];

/* ── The conversation ────────────────────────────────────────────────── */

export const QUESTIONS: AssistantQuestion[] = [
  /* Student */
  {
    id: "name",
    label: "Full name",
    kind: "text",
    placeholder: "e.g. Dipak Thapa",
    filled: (c) => (has(c.values.firstName) && has(c.values.lastName) ? tidyName(`${c.values.firstName} ${c.values.lastName}`) : null),
    ask: () => "Let's start with the student. What's their **full name**?",
    keep: (c) => ({ firstName: tidyName(c.values.firstName), lastName: tidyName(c.values.lastName) }),
    answer: (input) => {
      const p = parseName(input);
      if (!p.ok) return p;
      const [first, ...rest] = p.words;
      return { ok: true, patch: { firstName: first, lastName: rest.join(" ") } };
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
      return `Is **${firstOf(c)}** a boy or a girl?${g ? ` From the name I'd guess ${g === "Male" ? "a boy" : "a girl"}.` : ""}`;
    },
    choices: (c) => {
      const g = guessGender(c.values.firstName, c.names);
      return [
        { label: "Boy", value: "Male", recommended: g === "Male" },
        { label: "Girl", value: "Female", recommended: g === "Female" },
        { label: "Other", value: "Other" },
      ];
    },
    answer: (input) => {
      const v = input.trim().toLowerCase();
      if (/^(m|male|boy|son|he|him)$/.test(v)) return { ok: true, patch: { gender: "Male" } };
      if (/^(f|female|girl|daughter|she|her)$/.test(v)) return { ok: true, patch: { gender: "Female" } };
      if (/^(o|other)$/.test(v)) return { ok: true, patch: { gender: "Other" } };
      return { ok: false, error: "Please pick Boy, Girl or Other." };
    },
  },
  {
    id: "dob",
    label: "Date of birth",
    kind: "date",
    placeholder: "e.g. 2015-04-12 or 12/04/2015",
    filled: filledText("dateOfBirth"),
    ask: (c) => `When was ${firstOf(c)} born? Type the date or pick it from the calendar.`,
    answer: (input, c) => {
      const iso = normalizeDate(input);
      if (!iso) return { ok: false, error: "I couldn't read that date. Try 2015-04-12, 12/04/2015 or 12 Apr 2015." };
      const age = ageOn(iso, c.today);
      if (age === null || new Date(iso) >= c.today) return { ok: false, error: "The date of birth has to be in the past." };
      if (age < 2 || age > 22) return { ok: false, error: `That makes the student ${age} years old. Please check the year.` };
      return { ok: true, patch: { dateOfBirth: iso }, ack: `So ${firstOf(c)} is **${age} years** old.` };
    },
  },
  {
    id: "photo",
    label: "Photo",
    kind: "photo",
    optional: true,
    filled: (c) => (c.values.photo ? "a photo" : null),
    ask: (c) => `Do you have a photo of ${firstOf(c)}? Upload it and I'll help you crop it. It's saved small (about 100 KB) but stays sharp.`,
    answer: (input, c) => (input === DONE && c.values.photo ? { ok: true, patch: {} } : { ok: false, error: "Upload a photo, or skip it for now." }),
  },
  {
    id: "blood",
    label: "Blood group",
    kind: "choice",
    optional: true,
    filled: filledText("bloodGroup"),
    ask: (c) => `What's ${firstOf(c)}'s blood group, if you know it?`,
    choices: () => chipList(BLOOD),
    answer: (input) => {
      const v = input.trim().toUpperCase().replace(/\s+/g, "").replace(/(POSITIVE|POS|VE)$/, "+").replace(/(NEGATIVE|NEG)$/, "-");
      return BLOOD.includes(v) ? { ok: true, patch: { bloodGroup: v } } : { ok: false, error: "Pick one of the blood groups, or skip." };
    },
  },
  {
    id: "religion",
    label: "Religion",
    kind: "choice",
    optional: true,
    filled: filledText("religion"),
    ask: () => "Religion?",
    choices: () => chipList(RELIGIONS),
    answer: textAnswer("religion", 2, true),
  },
  {
    id: "nationality",
    label: "Nationality",
    kind: "choice",
    ask: (c) => `And ${pronoun(c)} nationality?`,
    choices: (c) => NATIONALITIES.map((n) => ({ label: n, value: n, recommended: n === (c.values.nationality || "Nepali") })),
    answer: textAnswer("nationality", 2, true),
  },

  /* Family */
  {
    id: "father",
    label: "Father",
    kind: "text",
    optional: true,
    placeholder: "Father's name",
    filled: filledText("fatherName"),
    ask: (c) => `Now the family. What's ${firstOf(c)}'s **father's name**?${has(c.values.lastName) ? ` A first name is enough, I'll add ${tidyName(c.values.lastName)}.` : ""}`,
    answer: nameAnswer("fatherName"),
  },
  {
    id: "fatherPhone",
    label: "Father's phone",
    kind: "tel",
    optional: true,
    placeholder: "98XXXXXXXX",
    skip: (c) => !has(c.values.fatherName),
    filled: filledText("fatherPhone"),
    ask: (c) => `${firstWord(c.values.fatherName)}'s mobile number?`,
    answer: phoneAnswer("fatherPhone"),
  },
  {
    id: "fatherJob",
    label: "Father's occupation",
    kind: "choice",
    optional: true,
    placeholder: "Or type an occupation",
    skip: (c) => !has(c.values.fatherName),
    filled: filledText("fatherOccupation"),
    ask: (c) => `What does ${firstWord(c.values.fatherName)} do for work?`,
    choices: () => chipList(OCCUPATIONS),
    answer: textAnswer("fatherOccupation", 2),
  },
  {
    id: "mother",
    label: "Mother",
    kind: "text",
    optional: true,
    placeholder: "Mother's name",
    filled: filledText("motherName"),
    ask: () => "What's the **mother's name**?",
    answer: nameAnswer("motherName"),
  },
  {
    id: "motherPhone",
    label: "Mother's phone",
    kind: "tel",
    optional: true,
    placeholder: "98XXXXXXXX",
    skip: (c) => !has(c.values.motherName),
    filled: filledText("motherPhone"),
    ask: (c) => `${firstWord(c.values.motherName)}'s mobile number?`,
    answer: phoneAnswer("motherPhone"),
  },
  {
    id: "motherJob",
    label: "Mother's occupation",
    kind: "choice",
    optional: true,
    placeholder: "Or type an occupation",
    skip: (c) => !has(c.values.motherName),
    filled: filledText("motherOccupation"),
    ask: (c) => `And what does ${firstWord(c.values.motherName)} do?`,
    choices: () => chipList(MOTHER_OCCUPATIONS),
    answer: textAnswer("motherOccupation", 2),
  },
  {
    id: "guardian",
    label: "Other guardian",
    kind: "text",
    // Needed only when there is no parent.
    optional: (c) => has(c.values.fatherName) || has(c.values.motherName),
    placeholder: "Guardian's name",
    filled: filledText("guardianName"),
    ask: (c) =>
      has(c.values.fatherName) || has(c.values.motherName)
        ? `Is there another guardian who looks after ${firstOf(c)}? Type their name, or skip.`
        : `Who looks after ${firstOf(c)}? I need at least one parent or **guardian's name**.`,
    answer: nameAnswer("guardianName"),
  },
  {
    id: "guardianRelation",
    label: "Guardian's relation",
    kind: "choice",
    placeholder: "Or type the relation",
    skip: (c) => !has(c.values.guardianName),
    filled: filledText("guardianRelation"),
    ask: (c) => `How is ${firstWord(c.values.guardianName)} related to ${firstOf(c)}?`,
    choices: () => chipList(RELATIONS),
    answer: textAnswer("guardianRelation", 2, true),
  },
  {
    id: "guardianPhone",
    label: "Guardian's phone",
    kind: "tel",
    optional: true,
    placeholder: "98XXXXXXXX",
    skip: (c) => !has(c.values.guardianName),
    filled: filledText("guardianPhone"),
    ask: (c) => `${firstWord(c.values.guardianName)}'s mobile number?`,
    answer: phoneAnswer("guardianPhone"),
  },

  /* Contact */
  {
    id: "phone",
    label: "Contact number",
    kind: "tel",
    placeholder: "98XXXXXXXX",
    filled: filledText("phone"),
    ask: (c) => {
      const first = contacts(c.values).find((x) => has(x.phone));
      return `Which number should the school use for ${firstOf(c)}?${first ? ` I'd use ${first.label.toLowerCase()}'s.` : ""}`;
    },
    choices: (c) => contacts(c.values).filter((x) => has(x.phone)).map((x, i) => ({ label: `${x.label}'s`, value: x.phone, hint: x.phone, recommended: i === 0 })),
    answer: phoneAnswer("phone"),
  },
  {
    id: "email",
    label: "Email",
    kind: "email",
    optional: true,
    placeholder: "name@example.com",
    filled: filledText("email"),
    ask: () => "An email address for school updates?",
    answer: (input) => (EMAIL_RE.test(input.trim()) ? { ok: true, patch: { email: input.trim().toLowerCase() } } : { ok: false, error: "That email doesn't look right. Check it, or skip." }),
  },
  {
    id: "address",
    label: "Address",
    kind: "text",
    optional: true,
    placeholder: "e.g. Baneshwor-10, Kathmandu",
    filled: filledText("currentAddress"),
    ask: (c) => `Where does ${firstOf(c)} live now?`,
    answer: textAnswer("currentAddress", 3),
  },
  {
    id: "sameAddress",
    label: "Permanent address",
    kind: "choice",
    skip: (c) => !has(c.values.currentAddress),
    ask: () => "Is that also the **permanent address**?",
    choices: (c) => [
      { label: "Yes, same", value: "yes", recommended: c.values.sameAddress },
      { label: "No, it's different", value: "no", recommended: !c.values.sameAddress },
    ],
    answer: (input, c) => {
      const v = input.trim().toLowerCase();
      if (/^(y|yes|same|yes, same)$/.test(v)) return { ok: true, patch: { sameAddress: true, permanentAddress: c.values.currentAddress } };
      if (/^(n|no|different|no, it's different)$/.test(v)) return { ok: true, patch: { sameAddress: false, permanentAddress: c.values.sameAddress ? "" : c.values.permanentAddress } };
      return { ok: false, error: "Is it the same address? Yes or no." };
    },
  },
  {
    id: "permanentAddress",
    label: "Permanent address",
    kind: "text",
    placeholder: "Permanent address",
    skip: (c) => c.values.sameAddress || !has(c.values.currentAddress),
    filled: filledText("permanentAddress"),
    ask: () => "What's the permanent address?",
    answer: textAnswer("permanentAddress", 3),
  },
  {
    id: "emergency",
    label: "Emergency contact",
    kind: "choice",
    placeholder: "Or type another name",
    filled: filledText("emergencyContactName"),
    ask: () => "Who should we call in an **emergency**?",
    choices: (c) => {
      const list = contacts(c.values);
      const rec = list.find((x) => has(x.phone)) ?? list[0];
      return list.map((x) => ({ label: `${x.label} · ${firstWord(x.name)}`, value: `@${x.key}`, hint: x.phone || undefined, recommended: x === rec }));
    },
    answer: (input, c) => {
      const ref = /^@(father|mother|guardian)$/.exec(input.trim());
      if (ref) {
        const x = contacts(c.values).find((k) => k.key === ref[1]);
        if (x) return { ok: true, patch: { emergencyContactName: x.name, emergencyContactPhone: has(x.phone) ? x.phone : "" } };
      }
      return nameAnswer("emergencyContactName")(input, c);
    },
  },
  {
    id: "emergencyPhone",
    label: "Emergency phone",
    kind: "tel",
    placeholder: "98XXXXXXXX",
    skip: (c) => !has(c.values.emergencyContactName),
    filled: filledText("emergencyContactPhone"),
    ask: (c) => `${firstWord(c.values.emergencyContactName)}'s mobile number for emergencies?`,
    choices: (c) => (has(c.values.phone) ? [{ label: "Same as contact number", value: c.values.phone, hint: c.values.phone, recommended: true }] : []),
    answer: phoneAnswer("emergencyContactPhone"),
  },

  /* Academic */
  {
    id: "year",
    label: "Academic year",
    kind: "choice",
    ask: () => "Which **academic year** is this admission for?",
    choices: (c) => c.years.map((y) => ({ label: y.name, value: y.id, hint: y.isCurrent ? "current" : undefined, recommended: y.id === c.values.academicYearId || (!c.values.academicYearId && y.isCurrent) })),
    answer: (input, c) => {
      const y = c.years.find((x) => x.id === input || x.name.toLowerCase() === input.trim().toLowerCase());
      return y ? { ok: true, patch: { academicYearId: y.id } } : { ok: false, error: "Please pick one of the years." };
    },
  },
  {
    id: "class",
    label: "Class",
    kind: "choice",
    placeholder: "Class name or number",
    filled: (c) => c.classes.find((x) => x.id === c.values.classId)?.name ?? null,
    ask: (c) => {
      const rec = recommendedClass(has(c.values.dateOfBirth) ? ageOn(c.values.dateOfBirth, c.today) : null, c.classes);
      return `Which class is ${firstOf(c)} joining?${rec ? ` For ${pronoun(c)} age, **${rec.name}** fits best.` : ""}`;
    },
    choices: (c) => {
      const rec = recommendedClass(has(c.values.dateOfBirth) ? ageOn(c.values.dateOfBirth, c.today) : null, c.classes);
      const i = rec ? c.classes.indexOf(rec) : -1;
      const around = i >= 0 ? c.classes.slice(Math.max(0, i - 2), i + 3) : c.classes;
      return around.map((cl) => ({ label: cl.name, value: cl.id, recommended: cl === rec }));
    },
    answer: (input, c) => {
      const cl = matchClass(input, c.classes);
      return cl ? { ok: true, patch: { classId: cl.id, sectionId: "" } } : { ok: false, error: `I couldn't find that class. Try a number like 5, or a name like ${c.classes[0]?.name ?? "Class 1"}.` };
    },
  },
  {
    id: "section",
    label: "Section",
    kind: "choice",
    skip: (c) => !has(c.values.classId) || sectionsOf(c).length === 0,
    filled: (c) => {
      const s = sectionsOf(c).find((x) => x.id === c.values.sectionId);
      return s ? `Section ${s.name}` : null;
    },
    ask: (c) => {
      const rec = emptiestSection(c);
      return `And the section?${rec ? ` **Section ${rec.name}** has the most free seats.` : ""}`;
    },
    choices: (c) => {
      const rec = emptiestSection(c);
      return sectionsOf(c).map((s) => ({
        label: `Section ${s.name}`,
        value: s.id,
        hint: s.free === undefined ? undefined : s.free > 0 ? `${s.free} free` : "full",
        recommended: s === rec,
      }));
    },
    answer: (input, c) => {
      const v = input.trim().toLowerCase().replace(/^section\s*/, "");
      const s = sectionsOf(c).find((x) => x.id === input || x.name.toLowerCase() === v);
      return s ? { ok: true, patch: { sectionId: s.id } } : { ok: false, error: "Please pick one of the sections." };
    },
  },
  {
    id: "roll",
    label: "Roll no.",
    kind: "number",
    optional: true,
    placeholder: "e.g. 12",
    filled: filledText("roll"),
    ask: () => "A **roll number**? You can skip this and assign it later.",
    answer: (input) => {
      const v = input.trim().replace(/^(?:roll\s*(?:no\.?|number)?\s*)/i, "");
      return /^\d{1,3}$/.test(v) ? { ok: true, patch: { roll: String(Number(v)) } } : { ok: false, error: "Roll numbers are numbers, like 12." };
    },
  },
  {
    id: "admissionDate",
    label: "Admission date",
    kind: "date",
    placeholder: "Admission date",
    ask: () => "When is the **admission date**?",
    choices: (c) => {
      const today = isoDay(c.today);
      return [{ label: "Today", value: today, recommended: true }];
    },
    answer: (input, c) => {
      const v = input.trim().toLowerCase();
      const iso = v === "today" ? isoDay(c.today) : normalizeDate(input);
      return iso ? { ok: true, patch: { admissionDate: iso } } : { ok: false, error: "I couldn't read that date. Try 2026-12-09 or 09/12/2026." };
    },
  },
  {
    id: "previousSchool",
    label: "Previous school",
    kind: "text",
    optional: true,
    placeholder: "School name",
    filled: filledText("previousSchool"),
    ask: (c) => `Which school did ${firstOf(c)} go to before?`,
    answer: textAnswer("previousSchool", 2),
  },

  /* Documents */
  {
    id: "documents",
    label: "Documents",
    kind: "documents",
    optional: true,
    ask: () => "Last step: the **documents**. Upload what you have now: birth certificate, transfer certificate or previous marksheet. The profile photo already covers the passport photo. Photos of papers can be cropped and straightened.",
    choices: (c) => (c.values.documents.length ? [{ label: `Done, ${c.values.documents.length} uploaded`, value: DONE, recommended: true }] : []),
    answer: (input, c) => (input === DONE && c.values.documents.length ? { ok: true, patch: {} } : { ok: false, error: "Upload at least one document, or skip for now." }),
  },
];

export const questionById = (id: string) => QUESTIONS.find((q) => q.id === id);

export const isOptional = (q: AssistantQuestion, ctx: AssistantCtx) => (typeof q.optional === "function" ? q.optional(ctx) : !!q.optional);

/** The question text, or a "keep it?" confirmation when the form already has a value. */
export function promptFor(q: AssistantQuestion, ctx: AssistantCtx): string {
  const have = q.filled?.(ctx);
  if (!have) return q.ask(ctx);
  if (q.kind === "photo") return `There's already a photo of ${firstOf(ctx)}. Keep it, or upload a new one?`;
  return `For **${q.label.toLowerCase()}** I have **${have}** from the form. Keep it, or type a new one.`;
}

/** Quick replies: "Keep" first when the form already has a value. */
export function choicesFor(q: AssistantQuestion, ctx: AssistantCtx): Choice[] {
  const base = q.choices?.(ctx) ?? [];
  if (!q.filled?.(ctx)) return base;
  return [{ label: q.kind === "photo" ? "Keep this photo" : "Keep it", value: KEEP, recommended: true }, ...base.map((c) => ({ ...c, recommended: false }))];
}

export function answerFor(q: AssistantQuestion, input: string, ctx: AssistantCtx): Answer {
  if (input === KEEP) return { ok: true, patch: q.keep?.(ctx) ?? {} };
  return q.answer(input, ctx);
}

/**
 * Index of the next question to ask: the first one at or after `from` that
 * isn't answered and applies, wrapping round to catch any left behind. -1
 * when everything is answered.
 */
export function nextQuestion(ctx: AssistantCtx, from = 0, answered: ReadonlySet<string> = new Set()): number {
  const n = QUESTIONS.length;
  for (let k = 0; k < n; k++) {
    const i = (from + k) % n;
    const q = QUESTIONS[i];
    if (!answered.has(q.id) && !q.skip?.(ctx)) return i;
  }
  return -1;
}

/** The recommended quick reply, if any. */
export function suggestion(q: AssistantQuestion, ctx: AssistantCtx): Choice | undefined {
  return choicesFor(q, ctx).find((c) => c.recommended);
}

/** Questions that apply now (for "n of m"). */
export const applicable = (ctx: AssistantCtx) => QUESTIONS.filter((q) => !q.skip?.(ctx));

/** Words that mean "skip this one". */
export const isSkip = (v: string) => /^(skip|none|no one|n\/a|na|-|don'?t know|not sure|later)$/i.test(v.trim());
/** Words that mean "go back". */
export const isUndo = (v: string) => /^(back|undo|go back|previous)$/i.test(v.trim());

/* ── Summary ─────────────────────────────────────────────────────────── */

export interface SummaryRow {
  /** Question to re-ask when the row is clicked. */
  q: string;
  label: string;
  value: string | null;
  required?: boolean;
  /** Schema fields behind the row, for error messages. */
  fields: (keyof StudentFormValues)[];
}

/** What the live summary shows, grouped like the form. */
export function summaryGroups(ctx: AssistantCtx, fmtDate: (iso: string) => string = (d) => d): { title: string; rows: SummaryRow[] }[] {
  const v = ctx.values;
  const val = (x: string | undefined | null) => (has(x) ? x.trim() : null);
  const person = (name: string, phone: string, extra?: string) => (has(name) ? [name.trim(), extra, phone].filter(has).join(" · ") : null);
  const cls = ctx.classes.find((c) => c.id === v.classId)?.name;
  const section = ctx.sections.find((s) => s.id === v.sectionId)?.name;
  const age = has(v.dateOfBirth) ? ageOn(v.dateOfBirth, ctx.today) : null;
  return [
    {
      title: "Student",
      rows: [
        { q: "name", label: "Name", value: val([v.firstName, v.lastName].filter(has).join(" ")), required: true, fields: ["firstName", "lastName"] },
        { q: "gender", label: "Gender", value: val(v.gender), required: true, fields: ["gender"] },
        { q: "dob", label: "Date of birth", value: has(v.dateOfBirth) ? `${fmtDate(v.dateOfBirth)}${age !== null ? ` (${age} yrs)` : ""}` : null, required: true, fields: ["dateOfBirth"] },
        { q: "photo", label: "Photo", value: v.photo ? "Uploaded" : null, fields: ["photo"] },
        { q: "blood", label: "Blood group", value: val(v.bloodGroup), fields: ["bloodGroup"] },
        { q: "religion", label: "Religion", value: val(v.religion), fields: ["religion"] },
        { q: "nationality", label: "Nationality", value: val(v.nationality), fields: ["nationality"] },
      ],
    },
    {
      title: "Family",
      rows: [
        { q: "father", label: "Father", value: person(v.fatherName, v.fatherPhone, v.fatherOccupation), fields: ["fatherName", "fatherPhone"] },
        { q: "mother", label: "Mother", value: person(v.motherName, v.motherPhone, v.motherOccupation), fields: ["motherName", "motherPhone"] },
        { q: "guardian", label: "Guardian", value: person(v.guardianName, v.guardianPhone, v.guardianRelation), fields: ["guardianName", "guardianPhone"] },
      ],
    },
    {
      title: "Contact",
      rows: [
        { q: "phone", label: "Phone", value: val(v.phone), required: true, fields: ["phone"] },
        { q: "email", label: "Email", value: val(v.email), fields: ["email"] },
        { q: "address", label: "Address", value: val(v.currentAddress), fields: ["currentAddress"] },
        { q: "emergency", label: "Emergency", value: person(v.emergencyContactName, v.emergencyContactPhone), required: true, fields: ["emergencyContactName", "emergencyContactPhone"] },
      ],
    },
    {
      title: "Academic",
      rows: [
        { q: "year", label: "Year", value: ctx.years.find((y) => y.id === v.academicYearId)?.name ?? null, required: true, fields: ["academicYearId"] },
        { q: "class", label: "Class", value: cls ? `${cls}${section ? ` · ${section}` : ""}` : null, required: true, fields: ["classId", "sectionId"] },
        { q: "roll", label: "Roll no.", value: val(v.roll), fields: ["roll"] },
        { q: "admissionDate", label: "Admitted on", value: has(v.admissionDate) ? fmtDate(v.admissionDate) : null, required: true, fields: ["admissionDate"] },
        { q: "previousSchool", label: "Previous school", value: val(v.previousSchool), fields: ["previousSchool"] },
        { q: "documents", label: "Documents", value: v.documents.length ? `${v.documents.length} uploaded` : null, fields: ["documents"] },
      ],
    },
  ];
}
