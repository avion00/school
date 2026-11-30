import { createContext } from "react";
import type { UseFormReturn } from "react-hook-form";

import type { SectionRef } from "@/types/teacher";

import type { TeacherFieldName, TeacherFormValues } from "./teacherFormSchema";

type Form = UseFormReturn<TeacherFormValues>;

export interface TeacherFormContextValue {
  form: Form;
  mode: "create" | "edit";
  sections: SectionRef[];
  /** Values the CV auto-fill put in (field → value), for the "auto-filled" tags. */
  autoFilled: Partial<Record<TeacherFieldName, unknown>>;
}

export const TeacherFormContext = createContext<TeacherFormContextValue | null>(null);
