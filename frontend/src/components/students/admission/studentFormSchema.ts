/**
 * Add / Edit student form: zod schema (per step), defaults, and conversion
 * to and from the service types. Shared by both pages.
 */
import { tenantKey } from "@/lib/tenancy/storage";
import { z } from "zod";

import { normalizePhone } from "@/lib/studentImport";
import type { Guardian, StudentInput, StudentProfile } from "@/types/student";

const phone = z
  .string()
  .trim()
  .refine((v) => !v || normalizePhone(v) !== null, "Enter a valid Nepali mobile number (98XXXXXXXX)");
const requiredPhone = z.string().trim().min(1, "Phone number is required").refine((v) => normalizePhone(v) !== null, "Enter a valid Nepali mobile number (98XXXXXXXX)");
const optionalEmail = z.string().trim().refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email");

export const studentFormSchema = z
  .object({
    // Step 1: Student info
    photo: z.object({ url: z.string(), file: z.instanceof(File).optional() }).nullable(),
    firstName: z.string().trim().min(1, "First name is required"),
    lastName: z.string().trim().min(1, "Last name is required"),
    dateOfBirth: z
      .string()
      .min(1, "Date of birth is required")
      .refine((v) => new Date(v) < new Date(), "Date of birth must be in the past"),
    gender: z.enum(["Male", "Female", "Other"], { errorMap: () => ({ message: "Choose a gender" }) }),
    bloodGroup: z.string(),
    religion: z.string(),
    nationality: z.string(),
    phone: requiredPhone,
    email: optionalEmail,
    currentAddress: z.string().trim(),
    sameAddress: z.boolean(),
    permanentAddress: z.string().trim(),
    // Step 2: Parents / guardian
    fatherName: z.string().trim(),
    fatherPhone: phone,
    fatherOccupation: z.string().trim(),
    motherName: z.string().trim(),
    motherPhone: phone,
    motherOccupation: z.string().trim(),
    guardianName: z.string().trim(),
    guardianRelation: z.string().trim(),
    guardianPhone: phone,
    emergencyContactName: z.string().trim().min(1, "Emergency contact is required"),
    emergencyContactPhone: requiredPhone,
    // Step 3: Academic
    academicYearId: z.string().min(1, "Choose an academic year"),
    classId: z.string().min(1, "Choose a class"),
    sectionId: z.string().min(1, "Choose a section"),
    roll: z.string().trim().refine((v) => !v || /^\d{1,3}$/.test(v), "Roll number must be a number"),
    admissionDate: z.string().min(1, "Admission date is required"),
    previousSchool: z.string().trim(),
    // Step 4: Documents
    documents: z.array(z.object({ kind: z.string(), fileName: z.string(), size: z.number(), originalSize: z.number().optional(), file: z.instanceof(File).optional() })),
  })
  .refine((v) => v.fatherName || v.motherName || v.guardianName, {
    message: "Add at least one parent or guardian",
    path: ["fatherName"],
  });

export type StudentFormValues = z.infer<typeof studentFormSchema>;

export type StepId = "student" | "parents" | "academic" | "documents";

export const FORM_STEPS: { id: StepId; label: string; short: string }[] = [
  { id: "student", label: "Student Info", short: "Personal" },
  { id: "parents", label: "Parent/Guardian", short: "Parents" },
  { id: "academic", label: "Academic", short: "Academic" },
  { id: "documents", label: "Documents", short: "Documents" },
];

/** Fields validated when leaving each step. */
export const STEP_FIELDS: Record<StepId, (keyof StudentFormValues)[]> = {
  student: ["firstName", "lastName", "dateOfBirth", "gender", "bloodGroup", "religion", "nationality", "phone", "email", "currentAddress", "permanentAddress"],
  parents: ["fatherName", "fatherPhone", "fatherOccupation", "motherName", "motherPhone", "motherOccupation", "guardianName", "guardianRelation", "guardianPhone", "emergencyContactName", "emergencyContactPhone"],
  academic: ["academicYearId", "classId", "sectionId", "roll", "admissionDate", "previousSchool"],
  documents: ["documents"],
};

/** Required fields per step, for the progress gauge. */
const REQUIRED: Record<StepId, (keyof StudentFormValues)[]> = {
  student: ["firstName", "lastName", "dateOfBirth", "gender", "phone"],
  parents: ["fatherName", "emergencyContactName", "emergencyContactPhone"],
  academic: ["academicYearId", "classId", "sectionId", "admissionDate"],
  documents: [],
};

const filled = (v: unknown) => (Array.isArray(v) ? v.length > 0 : typeof v === "string" ? v.trim() !== "" : v != null);

/** Share of required fields filled (0–100), and which steps are complete. */
export function formProgress(values: Partial<StudentFormValues>): { pct: number; stepsDone: StepId[] } {
  const all = Object.values(REQUIRED).flat();
  const done = all.filter((f) => filled(values[f])).length;
  const stepsDone = FORM_STEPS.map((s) => s.id).filter((id) => REQUIRED[id].every((f) => filled(values[f])) && (id !== "documents" || filled(values.documents)));
  return { pct: Math.round((done / all.length) * 100), stepsDone };
}

export function emptyStudentForm(defaults: { academicYearId?: string } = {}): StudentFormValues {
  return {
    photo: null, firstName: "", lastName: "", dateOfBirth: "", gender: "Male", bloodGroup: "", religion: "", nationality: "Nepali",
    phone: "", email: "", currentAddress: "", sameAddress: true, permanentAddress: "",
    fatherName: "", fatherPhone: "", fatherOccupation: "", motherName: "", motherPhone: "", motherOccupation: "",
    guardianName: "", guardianRelation: "", guardianPhone: "", emergencyContactName: "", emergencyContactPhone: "",
    academicYearId: defaults.academicYearId ?? "", classId: "", sectionId: "", roll: "", admissionDate: new Date().toISOString().slice(0, 10), previousSchool: "",
    documents: [],
  };
}

export function fromProfile(p: StudentProfile): StudentFormValues {
  const by = (r: Guardian["relation"]) => p.guardians.find((g) => g.relation === r);
  const father = by("father");
  const mother = by("mother");
  const other = p.guardians.find((g) => g !== father && g !== mother);
  return {
    photo: p.photoUrl ? { url: p.photoUrl } : null,
    firstName: p.firstName, lastName: p.lastName, dateOfBirth: p.dateOfBirth, gender: p.gender || "Other", bloodGroup: p.bloodGroup,
    religion: p.religion, nationality: p.nationality, phone: p.phone, email: p.email, currentAddress: p.currentAddress,
    sameAddress: p.currentAddress === p.permanentAddress, permanentAddress: p.permanentAddress,
    fatherName: father?.name ?? "", fatherPhone: father?.phone ?? "", fatherOccupation: father?.occupation ?? "",
    motherName: mother?.name ?? "", motherPhone: mother?.phone ?? "", motherOccupation: mother?.occupation ?? "",
    guardianName: other?.name ?? "", guardianRelation: other?.relation ?? "", guardianPhone: other?.phone ?? "",
    emergencyContactName: p.emergencyContactName, emergencyContactPhone: p.emergencyContactPhone,
    academicYearId: p.academicYearId, classId: p.classId, sectionId: p.sectionId ?? "", roll: p.roll === null ? "" : String(p.roll),
    admissionDate: p.admissionDate, previousSchool: p.previousSchool, documents: [],
  };
}

const tidyPhone = (v: string) => (v ? normalizePhone(v) ?? v : "");

export function toInput(v: StudentFormValues): StudentInput {
  const guardians: Guardian[] = [];
  if (v.fatherName) guardians.push({ relation: "father", name: v.fatherName, phone: tidyPhone(v.fatherPhone), email: "", occupation: v.fatherOccupation, isPrimary: true });
  if (v.motherName) guardians.push({ relation: "mother", name: v.motherName, phone: tidyPhone(v.motherPhone), email: "", occupation: v.motherOccupation, isPrimary: !v.fatherName });
  if (v.guardianName) guardians.push({ relation: "guardian", name: v.guardianName, phone: tidyPhone(v.guardianPhone), email: "", occupation: v.guardianRelation, isPrimary: !v.fatherName && !v.motherName });
  return {
    firstName: v.firstName, lastName: v.lastName, dateOfBirth: v.dateOfBirth, gender: v.gender, bloodGroup: v.bloodGroup, religion: v.religion,
    nationality: v.nationality, phone: tidyPhone(v.phone), email: v.email, currentAddress: v.currentAddress,
    permanentAddress: v.sameAddress ? v.currentAddress : v.permanentAddress, photo: v.photo,
    academicYearId: v.academicYearId, classId: v.classId, sectionId: v.sectionId, roll: v.roll ? Number(v.roll) : null,
    admissionDate: v.admissionDate, previousSchool: v.previousSchool, guardians,
    emergencyContactName: v.emergencyContactName, emergencyContactPhone: tidyPhone(v.emergencyContactPhone), documents: v.documents,
  };
}

/* ── Drafts (Add Student) ─────────────────────────────────────────────── */

const draftKey = () => tenantKey("admission-draft");

/** Saves everything except files (they can't be stored); returns false if storage is unavailable. */
export function saveDraft(values: StudentFormValues, step: number): boolean {
  try {
    const { photo: _photo, documents, ...rest } = values;
    localStorage.setItem(draftKey(), JSON.stringify({ values: { ...rest, documents: documents.map(({ file: _f, ...d }) => d) }, step, savedAt: new Date().toISOString() }));
    return true;
  } catch {
    return false;
  }
}

export function loadDraft(): { values: Partial<StudentFormValues>; step: number; savedAt: string } | null {
  try {
    const raw = localStorage.getItem(draftKey());
    return raw ? JSON.parse(raw) : null;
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
