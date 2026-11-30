/** Template variables: "{student_name}" placeholders, rendering and validation. */
import { currencySymbol, formatDate, formatNumber, formatTime } from "@/lib/format";
import type { Language, Template } from "@/types/communication";

const VAR = /\{([a-z_][a-z0-9_]*)\}/gi;

/** Every variable a template body uses, in order, without repeats. */
export function extractVariables(body: string): string[] {
  const seen = new Set<string>();
  for (const m of body.matchAll(VAR)) seen.add(m[1].toLowerCase());
  return [...seen];
}

const school = { name: "Sunrise Academy", link: "sunrise.edu.np/app" };
/** The school's name and app link in previews (kept in step by the settings store). */
export const setTemplateSchool = (name: string, link: string) => {
  school.name = name;
  school.link = link;
};

const examples = { student: "Aarav Thapa", parent: "Sita Thapa", teacher: "Bikash Rai" };
/** The example people in previews (the school's own names). */
export const setTemplatePeople = (people: typeof examples) => Object.assign(examples, people);

/** Variables a sender can fill, with an example value for previews in the school's formats. */
export const KNOWN_VARIABLES: Record<string, string> = {
  get student_name() {
    return examples.student;
  },
  get parent_name() {
    return examples.parent;
  },
  class: "8A",
  get date() {
    return formatDate("2025-11-26");
  },
  get time() {
    return formatTime("14:00");
  },
  get amount() {
    return formatNumber(4500);
  },
  get due_date() {
    return formatDate("2025-11-30");
  },
  event_name: "Annual Sports Day",
  get school_name() {
    return school.name;
  },
  get teacher_name() {
    return examples.teacher;
  },
  exam_name: "Second Terminal Exam",
  get link() {
    return school.link;
  },
};

export interface TemplateCheck {
  /** Used but no value given. */
  missing: string[];
  /** Used but not a known variable (likely a typo). */
  unknown: string[];
  /** Unbalanced braces such as "{student_name". */
  malformed: boolean;
  ok: boolean;
}

export function validateTemplate(body: string, values: Record<string, string | number | undefined> = {}, known: readonly string[] = Object.keys(KNOWN_VARIABLES)): TemplateCheck {
  const used = extractVariables(body);
  const knownSet = new Set(known);
  const unknown = used.filter((v) => !knownSet.has(v));
  const missing = used.filter((v) => knownSet.has(v) && (values[v] === undefined || values[v] === ""));
  const open = (body.match(/\{/g) ?? []).length;
  const close = (body.match(/\}/g) ?? []).length;
  const malformed = open !== close || /\{[^}]*\{/.test(body);
  return { missing, unknown, malformed, ok: !unknown.length && !missing.length && !malformed };
}

/** Fills the variables; unknown or empty ones stay as "{name}" so nothing silently disappears. */
export function renderTemplate(body: string, values: Record<string, string | number | undefined>): string {
  // Templates written with "Rs" before an amount follow the school's currency symbol.
  const symbol = currencySymbol();
  const text = symbol === "Rs" ? body : body.replace(/\bRs\.?(?=\s*\{amount\})/g, symbol);
  return text.replace(VAR, (whole, name: string) => {
    const v = values[name.toLowerCase()];
    return v === undefined || v === "" ? whole : String(v);
  });
}

/** The body in the wanted language, falling back to English (then any version). */
export function bodyFor(template: Pick<Template, "body">, language: Language): { body: string; language: Language; fallback: boolean } {
  const want = template.body[language];
  if (want) return { body: want, language, fallback: false };
  const en = template.body.en;
  if (en) return { body: en, language: "en", fallback: language !== "en" };
  const ne = template.body.ne ?? "";
  return { body: ne, language: "ne", fallback: language !== "ne" };
}

/** Splits a body into text and variable parts (to highlight variables in an editor). */
export function tokenize(body: string): { text: string; variable: boolean }[] {
  const out: { text: string; variable: boolean }[] = [];
  let last = 0;
  for (const m of body.matchAll(VAR)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ text: body.slice(last, i), variable: false });
    out.push({ text: m[0], variable: true });
    last = i + m[0].length;
  }
  if (last < body.length) out.push({ text: body.slice(last), variable: false });
  return out;
}
