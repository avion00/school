/**
 * The Student service: one import for every student data need. Picks the
 * in-memory mock store or the real API by VITE_USE_MOCKS (see services/source.ts).
 * To move a call to the backend, implement it in apiSource.ts; no UI changes.
 */
import { scopedService } from "@/services/tenantClient";
import { USE_MOCKS } from "@/services/source";
import { validateRows } from "@/lib/studentImport";
import type { AcademicOptions, ImportRow, ValidatedImportRow } from "@/types/student";

import { apiSource } from "./apiSource";
import { mockSource } from "./mockSource";
import type { StudentDataSource } from "./source";

export type { ImportTarget, StudentDataSource } from "./source";

const source: StudentDataSource = USE_MOCKS ? mockSource : apiSource;

export const studentService = scopedService({
  ...source,
  /** Validates import rows against the school's classes. Pure, runs in the browser. */
  validateImport(rows: ImportRow[], options: AcademicOptions, hasTargetClass: boolean): ValidatedImportRow[] {
    return validateRows(rows, { classNames: options.classes.map((c) => c.name), hasTargetClass });
  },
});
