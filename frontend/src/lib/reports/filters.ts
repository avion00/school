/**
 * Report filters: a typed schema per report, with the values kept in the URL so
 * any report link can be shared. Pure; the choices come in as a `ReportReference`.
 */
import { formatDate } from "@/lib/format";
import { longMonth, TERMS } from "@/lib/reports/periods";
import type { FilterDef, FilterValues, Option, ReportClock, ReportReference } from "@/types/reports";

export const ALL = "all";

const PATTERN: Partial<Record<FilterDef["kind"], RegExp>> = {
  month: /^\d{4}-(0[1-9]|1[0-2])$/,
  date: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/,
  threshold: /^\d{1,3}$/,
  class: /^(all|c\d{1,2})$/,
};

const clockOf = (def: FilterDef): ReportClock => def.clock ?? "attendance";

/** The choices of one filter, given the values picked so far (sections follow the class). */
export function optionsFor(def: FilterDef, values: FilterValues, ref: ReportReference): Option[] {
  const all = (label: string): Option[] => (def.required ? [] : [{ value: ALL, label }]);
  switch (def.kind) {
    case "class":
      return [...all(def.allLabel ?? "All classes"), ...ref.classes];
    case "section":
      return [...all(def.allLabel ?? "All sections"), ...(ref.sections[values.classId] ?? [])];
    case "exam":
      return ref.exams.map(({ value, label }) => ({ value, label }));
    case "term":
      return TERMS.map((t) => ({ value: t.id, label: `${t.label} · ${ref.session}` }));
    case "month":
      return ref.months[clockOf(def)];
    case "department":
      return [...all(def.allLabel ?? "All departments"), ...ref.departments];
    case "student":
      return ref.students
        .filter((s) => (!values.classId || values.classId === ALL || s.classId === values.classId) && (!values.sectionId || values.sectionId === ALL || s.sectionId === values.sectionId))
        .map(({ value, label }) => ({ value, label }));
    case "select":
      return def.options ?? [];
    default:
      return [];
  }
}

export function defaultFor(def: FilterDef, values: FilterValues, ref: ReportReference): string {
  if (def.default !== undefined) return def.default;
  switch (def.kind) {
    case "date":
      return ref.today[clockOf(def)];
    case "month":
      return ref.today[clockOf(def)].slice(0, 7);
    case "exam":
      return ref.defaultExam;
    case "term":
      return "t2";
    case "threshold":
      return "75";
    case "class":
    case "department":
    case "section":
    case "student":
      return def.required ? (optionsFor(def, values, ref)[0]?.value ?? "") : ALL;
    default:
      return def.options?.[0]?.value ?? "";
  }
}

function isValid(def: FilterDef, value: string, values: FilterValues, ref: ReportReference | null): boolean {
  const pattern = PATTERN[def.kind];
  if (pattern && !pattern.test(value)) return false;
  if (def.kind === "threshold") return Number(value) >= (def.min ?? 0) && Number(value) <= (def.max ?? 100);
  if (def.kind === "select") return (def.options ?? []).some((o) => o.value === value);
  // Choices that depend on data are checked once the reference is known.
  if (ref && (def.kind === "class" || def.kind === "section" || def.kind === "exam" || def.kind === "department" || def.kind === "student" || def.kind === "term")) {
    return optionsFor(def, values, ref).some((o) => o.value === value);
  }
  return value !== "";
}

/** Raw (URL) values → a complete, valid set. Anything missing or wrong takes the default. */
export function resolveFilters(defs: FilterDef[], raw: FilterValues, ref: ReportReference): FilterValues {
  const out: FilterValues = {};
  // In schema order, so a section can depend on the class before it.
  for (const def of defs) {
    const value = raw[def.key];
    out[def.key] = value !== undefined && isValid(def, value, out, ref) ? value : defaultFor(def, out, ref);
  }
  return out;
}

/** The URL values a report understands (unknown and malformed ones are dropped). */
export function filtersFromParams(defs: FilterDef[], params: URLSearchParams): FilterValues {
  const out: FilterValues = {};
  for (const def of defs) {
    const value = params.get(def.key);
    if (value !== null && isValid(def, value, out, null)) out[def.key] = value;
  }
  return out;
}

/** Values → query string. With a reference, defaults are left out to keep links short. */
export function filtersToParams(defs: FilterDef[], values: FilterValues, ref?: ReportReference): URLSearchParams {
  const params = new URLSearchParams();
  const seen: FilterValues = {};
  for (const def of defs) {
    const value = values[def.key];
    if (value !== undefined && value !== "" && (!ref || value !== defaultFor(def, seen, ref))) params.set(def.key, value);
    if (value !== undefined) seen[def.key] = value;
  }
  return params;
}

/** A link to a report with its filters applied. */
export function reportPath(reportId: string, values: FilterValues = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value !== "" && value !== undefined) params.set(key, value);
  const q = params.toString();
  return `/reports/run/${encodeURIComponent(reportId)}${q ? `?${q}` : ""}`;
}

/** One filter in words ("Class 10", "Section A", "Below 75%"). */
export function filterText(def: FilterDef, values: FilterValues, ref: ReportReference): string {
  const value = values[def.key];
  if (value === undefined || value === "") return "";
  if (def.kind === "date") {
    return formatDate(value);
  }
  if (def.kind === "month") return longMonth(value);
  if (def.kind === "threshold") return `${def.label} ${value}%`;
  const label = optionsFor(def, values, ref).find((o) => o.value === value)?.label ?? value;
  return def.kind === "section" && value !== ALL ? `Section ${label}` : label;
}

export const describeFilters = (defs: FilterDef[], values: FilterValues, ref: ReportReference) =>
  defs.map((d) => filterText(d, values, ref)).filter(Boolean).join(" · ");
