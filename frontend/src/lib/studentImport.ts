/**
 * Bulk student import: header matching, row validation and file I/O.
 * Validation is pure (unit-tested); parsing and template generation lazily
 * load SheetJS / PapaParse so they only ship with the import page.
 */
import type { ImportError, ImportField, ImportRow, ValidatedImportRow } from "@/types/student";

export interface ImportFieldDef {
  field: ImportField;
  label: string;
  required: boolean;
  /** Lower-case header spellings that map to this field. */
  synonyms: string[];
  example: string;
}

export const IMPORT_FIELDS: ImportFieldDef[] = [
  { field: "name", label: "Name", required: true, synonyms: ["name", "full name", "student name", "student"], example: "Maya Tamrakar" },
  { field: "gender", label: "Gender", required: true, synonyms: ["gender", "sex"], example: "Male" },
  { field: "dateOfBirth", label: "Date of Birth", required: true, synonyms: ["dob", "date of birth", "birth date", "birthday"], example: "2012-03-14" },
  { field: "className", label: "Class", required: false, synonyms: ["class", "grade", "class name"], example: "Class 8" },
  { field: "section", label: "Section", required: false, synonyms: ["section", "sec"], example: "A" },
  { field: "guardianName", label: "Guardian", required: true, synonyms: ["guardian", "guardian name", "parent", "parent name", "father name"], example: "Hira Tamrakar" },
  { field: "phone", label: "Phone", required: true, synonyms: ["phone", "mobile", "contact", "phone number", "guardian phone"], example: "+977 9841234567" },
  { field: "email", label: "Email", required: false, synonyms: ["email", "e-mail", "email address"], example: "aarav@school.com" },
  { field: "address", label: "Address", required: false, synonyms: ["address", "current address", "city"], example: "Kathmandu, Nepal" },
  { field: "bloodGroup", label: "Blood Group", required: false, synonyms: ["blood group", "blood"], example: "B+" },
];

export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;
export const IMPORT_ACCEPT = ".xlsx,.xls,.csv";

const norm = (s: string) => s.trim().toLowerCase().replace(/[_\s]+/g, " ").replace(/[^a-z0-9+ -]/g, "");

/** Column index → field, matched by header name; unknown columns map to null. */
export function autoMapHeaders(headers: string[]): (ImportField | null)[] {
  const used = new Set<ImportField>();
  return headers.map((h) => {
    const key = norm(h);
    const def = IMPORT_FIELDS.find((f) => !used.has(f.field) && (f.synonyms.includes(key) || norm(f.label) === key));
    if (!def) return null;
    used.add(def.field);
    return def.field;
  });
}

export function missingRequired(mapping: (ImportField | null)[]): ImportFieldDef[] {
  return IMPORT_FIELDS.filter((f) => f.required && !mapping.includes(f.field));
}

const EMPTY_VALUES = Object.fromEntries(IMPORT_FIELDS.map((f) => [f.field, ""])) as Record<ImportField, string>;

/** Data rows (header row excluded) → import rows using a column mapping. Blank lines are dropped. */
export function rowsFromTable(table: string[][], mapping: (ImportField | null)[]): ImportRow[] {
  return table
    .slice(1)
    .map((cells, i) => {
      const values = { ...EMPTY_VALUES };
      mapping.forEach((field, col) => {
        if (field) values[field] = String(cells[col] ?? "").trim();
      });
      return { rowNo: i + 1, values };
    })
    .filter((r) => Object.values(r.values).some(Boolean));
}

/* ── Normalisers ──────────────────────────────────────────────────────── */

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number) => String(n).padStart(2, "0");

/** Accepts 2012-03-14, 14/03/2012, 14-03-2012, 14 Mar 2012. Returns ISO or null. */
export function normalizeDate(value: string): string | null {
  const v = value.trim();
  let y: number, m: number, d: number;
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v);
  if (match) [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else if ((match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v))) [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else if ((match = /^(\d{1,2})\s+([a-z]{3})[a-z]*\.?\s+(\d{4})$/i.exec(v))) {
    const mi = MONTHS.indexOf(match[2].toLowerCase());
    if (mi < 0) return null;
    [d, m, y] = [Number(match[1]), mi + 1, Number(match[3])];
  } else return null;
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

export function normalizeGender(value: string): "Male" | "Female" | "Other" | null {
  const v = value.trim().toLowerCase();
  if (["m", "male", "boy"].includes(v)) return "Male";
  if (["f", "female", "girl"].includes(v)) return "Female";
  if (["o", "other"].includes(v)) return "Other";
  return null;
}

/** Nepali mobile numbers: 98XXXXXXXX / 97XXXXXXXX, optional +977. Returns "+977 98XXXXXXXX" or null. */
export function normalizePhone(value: string): string | null {
  const digits = value.replace(/[\s()-]/g, "").replace(/^\+?977/, "");
  return /^9[678]\d{8}$/.test(digits) ? `+977 ${digits}` : null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* ── Validation ───────────────────────────────────────────────────────── */

export interface ImportContext {
  /** Known class names ("Class 8"); class values are optional when a target class is chosen. */
  classNames: string[];
  hasTargetClass: boolean;
}

export function matchClass(value: string, classNames: string[]): string | null {
  const v = norm(value).replace(/^class /, "");
  return classNames.find((c) => norm(c).replace(/^class /, "") === v) ?? null;
}

export function validateRow(row: ImportRow, ctx: ImportContext): ImportError[] {
  const v = row.values;
  const errors: ImportError[] = [];
  const add = (field: ImportField, message: string) => errors.push({ field, message });

  if (v.name.trim().split(/\s+/).filter(Boolean).length < 2) add("name", v.name ? "Enter first and last name" : "Name missing");
  if (!v.gender) add("gender", "Gender missing");
  else if (!normalizeGender(v.gender)) add("gender", "Use Male, Female or Other");
  if (!v.dateOfBirth) add("dateOfBirth", "Date of birth missing");
  else {
    const iso = normalizeDate(v.dateOfBirth);
    if (!iso) add("dateOfBirth", "Invalid date of birth");
    else if (new Date(iso) > new Date()) add("dateOfBirth", "Date of birth is in the future");
  }
  if (v.className && !matchClass(v.className, ctx.classNames)) add("className", "Unknown class");
  if (!v.className && !ctx.hasTargetClass) add("className", "Class missing");
  if (!v.guardianName.trim()) add("guardianName", "Guardian missing");
  if (!v.phone) add("phone", "Phone number missing");
  else if (!normalizePhone(v.phone)) add("phone", "Invalid phone number");
  if (v.email && !EMAIL_RE.test(v.email)) add("email", "Invalid email");
  return errors;
}

/** Validates every row; also flags duplicates (same name + date of birth) within the file. */
export function validateRows(rows: ImportRow[], ctx: ImportContext): ValidatedImportRow[] {
  const seen = new Map<string, number>();
  return rows.map((row) => {
    const errors = validateRow(row, ctx);
    const key = `${norm(row.values.name)}|${normalizeDate(row.values.dateOfBirth) ?? row.values.dateOfBirth}`;
    const first = seen.get(key);
    if (first !== undefined && row.values.name) errors.push({ field: "name", message: `Duplicate of row ${first}` });
    else seen.set(key, row.rowNo);
    return { ...row, errors };
  });
}

/* ── File I/O ─────────────────────────────────────────────────────────── */

/** Reads .xlsx/.xls (first sheet) or .csv into a 2-D array of strings. */
export async function parseImportFile(file: File): Promise<string[][]> {
  if (/\.csv$/i.test(file.name)) {
    const { default: Papa } = await import("papaparse");
    const text = await file.text();
    const res = Papa.parse<string[]>(text, { skipEmptyLines: "greedy" });
    return res.data.map((r) => r.map((c) => String(c ?? "")));
  }
  const XLSX = await import("xlsx");
  const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false, dateNF: "yyyy-mm-dd", blankrows: false, defval: "" });
}

/** Downloads an .xlsx template with the expected headers and one example row. */
export async function downloadImportTemplate() {
  const XLSX = await import("xlsx");
  const sheet = XLSX.utils.aoa_to_sheet([IMPORT_FIELDS.map((f) => f.label), IMPORT_FIELDS.map((f) => f.example)]);
  sheet["!cols"] = IMPORT_FIELDS.map((f) => ({ wch: Math.max(14, f.label.length + 4) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, "Students");
  XLSX.writeFile(wb, "student-import-template.xlsx");
}

/* ── Fixes and export for the review sheet ────────────────────────────── */

export const GENDER_OPTIONS = ["Male", "Female", "Other"];
export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

/** "maya  TAMRAKAR" → "Maya Tamrakar". Words already in mixed case ("McDonald") are kept. */
function tidyName(value: string): string {
  return value
    .trim()
    .split(/\s+/)
    .map((w) => (w !== w.toLowerCase() && w !== w.toUpperCase() ? w : w.toLowerCase().replace(/(^|['-])\p{L}/gu, (c) => c.toUpperCase())))
    .join(" ");
}

/**
 * The safe corrections for one row: spacing and case, genders like "f",
 * dates like 14/03/2012, phones without +977, class names like "8". A value
 * is only replaced when the fix is certain; anything else is left for a person.
 */
export function autoFixValues(values: Record<ImportField, string>, classNames: string[]): Record<ImportField, string> {
  const next = { ...values };
  for (const f of IMPORT_FIELDS) next[f.field] = (next[f.field] ?? "").trim().replace(/\s+/g, " ");
  if (next.name) next.name = tidyName(next.name);
  if (next.guardianName) next.guardianName = tidyName(next.guardianName);
  next.gender = normalizeGender(next.gender) ?? next.gender;
  next.dateOfBirth = normalizeDate(next.dateOfBirth) ?? next.dateOfBirth;
  next.phone = normalizePhone(next.phone) ?? next.phone;
  if (next.className) next.className = matchClass(next.className, classNames) ?? next.className;
  next.section = next.section.toUpperCase();
  next.email = next.email.toLowerCase();
  const blood = next.bloodGroup.toUpperCase().replace(/\s+/g, "").replace(/([+-])VE$/, "$1").replace(/POS(ITIVE)?$/, "+").replace(/NEG(ATIVE)?$/, "-");
  if (BLOOD_GROUPS.includes(blood)) next.bloodGroup = blood;
  return next;
}

/** Downloads the rows as they are now (after edits) as an .xlsx with the template's headers. */
export async function downloadImportRows(rows: { values: Record<ImportField, string> }[], fileName = "students-corrected.xlsx") {
  const XLSX = await import("xlsx");
  const sheet = XLSX.utils.aoa_to_sheet([IMPORT_FIELDS.map((f) => f.label), ...rows.map((r) => IMPORT_FIELDS.map((f) => r.values[f.field] ?? ""))]);
  sheet["!cols"] = IMPORT_FIELDS.map((f) => ({ wch: Math.max(14, f.label.length + 4) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, "Students");
  XLSX.writeFile(wb, fileName);
}
