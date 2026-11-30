/**
 * Add / Edit teacher form: zod schema, steps, defaults, progress, drafts and
 * conversion to and from the service's `TeacherInput`. Shared by both pages.
 */
import { tenantKey } from "@/lib/tenancy/storage";
import { z } from "zod";

import { normalizePhone } from "@/lib/studentImport";
import { DEPARTMENTS } from "@/lib/teachers";
import type { DepartmentId, TeacherInput } from "@/types/teacher";

const requiredPhone = z
  .string()
  .trim()
  .min(1, "Phone number is required")
  .refine((v) => normalizePhone(v) !== null, "Enter a valid Nepali mobile number (98XXXXXXXX)");
const email = z.string().trim().min(1, "Email is required").email("Enter a valid email");
const amount = z.string().trim().refine((v) => !v || /^\d+(\.\d+)?$/.test(v), "Enter an amount in rupees");
const year = z.string().trim().refine((v) => !v || /^(19|20)\d{2}$/.test(v), "Enter a year like 2014");

const DEPARTMENT_IDS = DEPARTMENTS.map((d) => d.id) as [DepartmentId, ...DepartmentId[]];

export const teacherFormSchema = z.object({
  // Personal
  photo: z.object({ url: z.string(), file: z.instanceof(File).optional() }).nullable(),
  title: z.enum(["Mr.", "Ms.", "Mrs.", "Dr."]),
  firstName: z.string().trim().min(1, "First name is required"),
  lastName: z.string().trim().min(1, "Last name is required"),
  gender: z.enum(["male", "female", "other"], { errorMap: () => ({ message: "Choose a gender" }) }),
  dateOfBirth: z
    .string()
    .min(1, "Date of birth is required")
    .refine((v) => new Date(v) < new Date(), "Date of birth must be in the past"),
  phone: requiredPhone,
  email,
  address: z.string().trim().min(1, "Address is required"),
  citizenshipNo: z.string().trim().min(1, "Citizenship number is required"),
  bloodGroup: z.string(),
  // Qualification & experience
  qualifications: z.array(z.object({ degree: z.string().trim().min(1, "Degree is required"), institution: z.string().trim(), year, grade: z.string().trim() })),
  experienceYears: z.string().trim().refine((v) => !v || /^\d{1,2}$/.test(v), "Years must be a number"),
  experience: z.array(z.object({ school: z.string().trim().min(1, "School is required"), role: z.string().trim(), from: year, to: year })),
  // Subjects & classes
  department: z.enum(DEPARTMENT_IDS, { errorMap: () => ({ message: "Choose a department" }) }),
  designation: z.string().trim(),
  subjects: z.array(z.string()).min(1, "Choose at least one subject"),
  sectionIds: z.array(z.string()),
  classTeacherOf: z.string(),
  // Salary & contract
  employmentType: z.enum(["full-time", "part-time", "contract"]),
  joinedOn: z.string().min(1, "Joining date is required"),
  contractEnd: z.string(),
  basicSalary: amount,
  allowances: amount,
  bankName: z.string().trim(),
  accountNo: z.string().trim(),
  panNo: z.string().trim().refine((v) => !v || /^\d{9}$/.test(v), "PAN is 9 digits"),
  // Documents & login
  documents: z.array(z.object({ kind: z.string(), fileName: z.string(), size: z.number(), file: z.instanceof(File).optional() })),
  loginEmail: z.string().trim(),
  sendLoginDetails: z.boolean(),
});

export type TeacherFormValues = z.infer<typeof teacherFormSchema>;
export type TeacherFieldName = keyof TeacherFormValues;

export type SectionId = "personal" | "qualification" | "subjects" | "salary" | "documents" | "login";

/** Add Teacher: five steps (documents and login share the last one). */
export const CREATE_STEPS: { id: SectionId; label: string; short: string; sections: SectionId[] }[] = [
  { id: "personal", label: "Personal Info", short: "Personal", sections: ["personal"] },
  { id: "qualification", label: "Qualification & Experience", short: "Qualification", sections: ["qualification"] },
  { id: "subjects", label: "Subjects & Classes", short: "Subjects", sections: ["subjects"] },
  { id: "salary", label: "Salary & Contract", short: "Salary", sections: ["salary"] },
  { id: "documents", label: "Documents & Login", short: "Documents & Login", sections: ["documents", "login"] },
];

/** Edit Teacher: six pill tabs. */
export const EDIT_TABS: { id: SectionId; label: string }[] = [
  { id: "personal", label: "Personal" },
  { id: "qualification", label: "Qualification" },
  { id: "subjects", label: "Subjects & Classes" },
  { id: "salary", label: "Salary & Contract" },
  { id: "documents", label: "Documents" },
  { id: "login", label: "Login & Access" },
];

/** Fields validated when leaving each section. */
export const SECTION_FIELDS: Record<SectionId, TeacherFieldName[]> = {
  personal: ["title", "firstName", "lastName", "gender", "dateOfBirth", "phone", "email", "address", "citizenshipNo", "bloodGroup"],
  qualification: ["qualifications", "experienceYears", "experience"],
  subjects: ["department", "designation", "subjects", "sectionIds", "classTeacherOf"],
  salary: ["employmentType", "joinedOn", "contractEnd", "basicSalary", "allowances", "bankName", "accountNo", "panNo"],
  documents: ["documents"],
  login: ["loginEmail", "sendLoginDetails"],
};

export const stepFields = (step: (typeof CREATE_STEPS)[number]) => step.sections.flatMap((s) => SECTION_FIELDS[s]);

/** Required fields per create step, for the progress gauge. */
const REQUIRED: Record<SectionId, TeacherFieldName[]> = {
  personal: ["firstName", "lastName", "dateOfBirth", "phone", "email", "address", "citizenshipNo"],
  qualification: ["qualifications"],
  subjects: ["subjects", "sectionIds"],
  salary: ["joinedOn", "basicSalary"],
  documents: ["documents"],
  login: [],
};

const filled = (v: unknown) => (Array.isArray(v) ? v.length > 0 : typeof v === "string" ? v.trim() !== "" : v != null);

/** Share of required fields filled (0–100) and which create steps are complete. */
export function formProgress(values: Partial<TeacherFormValues>): { pct: number; stepsDone: SectionId[] } {
  const all = Object.values(REQUIRED).flat();
  const done = all.filter((f) => filled(values[f])).length;
  const stepsDone = CREATE_STEPS.filter((s) => s.sections.every((sec) => REQUIRED[sec].every((f) => filled(values[f])))).map((s) => s.id);
  return { pct: Math.round((done / all.length) * 100), stepsDone };
}

export function emptyTeacherForm(): TeacherFormValues {
  return {
    photo: null, title: "Mr.", firstName: "", lastName: "", gender: "male", dateOfBirth: "", phone: "", email: "", address: "", citizenshipNo: "", bloodGroup: "",
    qualifications: [], experienceYears: "", experience: [],
    department: "science", designation: "Teacher", subjects: [], sectionIds: [], classTeacherOf: "",
    employmentType: "full-time", joinedOn: new Date().toISOString().slice(0, 10), contractEnd: "", basicSalary: "", allowances: "", bankName: "", accountNo: "", panNo: "",
    documents: [], loginEmail: "", sendLoginDetails: true,
  };
}

export function fromInput(i: TeacherInput): TeacherFormValues {
  return {
    photo: i.photoUrl ? { url: i.photoUrl } : null,
    title: i.title, firstName: i.firstName, lastName: i.lastName, gender: i.gender, dateOfBirth: i.dateOfBirth, phone: i.phone, email: i.email,
    address: i.address, citizenshipNo: i.citizenshipNo, bloodGroup: i.bloodGroup,
    qualifications: i.qualifications.map((q) => ({ degree: q.degree, institution: q.institution, year: String(q.year), grade: q.grade ?? "" })),
    experienceYears: String(i.experienceYears),
    experience: i.experience.map((e) => ({ school: e.school, role: e.role, from: String(e.from), to: e.to === null ? "" : String(e.to) })),
    department: i.department, designation: i.designation, subjects: i.subjects, sectionIds: [...i.sectionIds].sort(), classTeacherOf: i.classTeacherOf ?? "",
    employmentType: i.employmentType, joinedOn: i.joinedOn, contractEnd: i.contractEnd ?? "",
    basicSalary: i.basicSalary ? String(i.basicSalary) : "", allowances: i.allowances ? String(i.allowances) : "",
    bankName: i.bankName, accountNo: i.accountNo, panNo: i.panNo,
    documents: [], loginEmail: i.loginEmail, sendLoginDetails: i.sendLoginDetails,
  };
}

const tidyPhone = (v: string) => (v ? normalizePhone(v) ?? v : "");
const num = (v: string) => (v ? Number(v) : 0);

export function toInput(v: TeacherFormValues): TeacherInput {
  return {
    title: v.title, firstName: v.firstName, lastName: v.lastName, gender: v.gender, dateOfBirth: v.dateOfBirth, phone: tidyPhone(v.phone),
    email: v.email, address: v.address, citizenshipNo: v.citizenshipNo, bloodGroup: v.bloodGroup, photoUrl: v.photo?.url ?? null,
    department: v.department, designation: v.designation || "Teacher", subjects: v.subjects,
    qualifications: v.qualifications.map((q) => ({ degree: q.degree, institution: q.institution, year: num(q.year), grade: q.grade || undefined })),
    experience: v.experience.map((e) => ({ school: e.school, role: e.role, from: num(e.from), to: e.to ? Number(e.to) : null })),
    experienceYears: num(v.experienceYears), sectionIds: v.sectionIds,
    classTeacherOf: v.classTeacherOf && v.sectionIds.includes(v.classTeacherOf) ? v.classTeacherOf : null,
    employmentType: v.employmentType, joinedOn: v.joinedOn, contractEnd: v.employmentType === "full-time" ? null : v.contractEnd || null,
    basicSalary: num(v.basicSalary), allowances: num(v.allowances), bankName: v.bankName, accountNo: v.accountNo, panNo: v.panNo,
    loginEmail: v.loginEmail, sendLoginDetails: v.sendLoginDetails,
  };
}

/** CV extraction → form values (only the fields that were found). */
export function cvToForm(fields: Partial<TeacherInput>): Partial<TeacherFormValues> {
  const out: Partial<TeacherFormValues> = {};
  if (fields.title) out.title = fields.title;
  if (fields.firstName) out.firstName = fields.firstName;
  if (fields.lastName) out.lastName = fields.lastName;
  if (fields.gender) out.gender = fields.gender;
  if (fields.dateOfBirth) out.dateOfBirth = fields.dateOfBirth;
  if (fields.phone) out.phone = fields.phone;
  if (fields.email) out.email = fields.email;
  if (fields.address) out.address = fields.address;
  if (fields.department) out.department = fields.department;
  if (fields.subjects) out.subjects = fields.subjects;
  if (fields.qualifications) out.qualifications = fields.qualifications.map((q) => ({ degree: q.degree, institution: q.institution, year: String(q.year), grade: q.grade ?? "" }));
  if (fields.experience) out.experience = fields.experience.map((e) => ({ school: e.school, role: e.role, from: String(e.from), to: e.to === null ? "" : String(e.to) }));
  if (fields.experienceYears !== undefined) out.experienceYears = String(fields.experienceYears);
  return out;
}

/* ── Drafts (Add Teacher) ─────────────────────────────────────────────── */

const draftKey = () => tenantKey("teacher-draft");

/** Saves everything except files (they can't be stored); returns false if storage is unavailable. */
export function saveDraft(values: TeacherFormValues, step: number): boolean {
  try {
    const { photo: _photo, documents, ...rest } = values;
    localStorage.setItem(draftKey(), JSON.stringify({ values: { ...rest, documents: documents.map(({ file: _f, ...d }) => d) }, step, savedAt: new Date().toISOString() }));
    return true;
  } catch {
    return false;
  }
}

export function loadDraft(): { values: Partial<TeacherFormValues>; step: number } | null {
  try {
    const raw = localStorage.getItem(draftKey());
    return raw ? (JSON.parse(raw) as { values: Partial<TeacherFormValues>; step: number }) : null;
  } catch {
    return null;
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(draftKey());
  } catch {
    /* nothing to clear */
  }
}
