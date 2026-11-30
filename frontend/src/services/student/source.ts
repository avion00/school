import type {
  AcademicOptions,
  IdCardData,
  ImportResult,
  ImportRow,
  OverviewScope,
  PromotionCandidate,
  PromotionPayload,
  PromotionResult,
  PromotionScope,
  StudentActivity,
  StudentAttendance,
  StudentDocument,
  StudentFees,
  StudentInput,
  StudentListQuery,
  StudentOverview,
  StudentPage,
  StudentProfile,
  StudentResults,
  StudentStats,
} from "@/types/student";

export interface ImportTarget {
  yearId: string;
  classId: string;
  sectionId: string;
}

/**
 * Everything the Student module can ask for. Two implementations:
 * mockSource (in-memory store) and apiSource (the Django API).
 * services/student/index.ts picks one with VITE_USE_MOCKS.
 */
export interface StudentDataSource {
  getAcademicOptions(): Promise<AcademicOptions>;
  getOverview(scope: OverviewScope, classId?: string): Promise<StudentOverview | null>;
  getStats(): Promise<StudentStats | null>;
  getStudents(query: StudentListQuery): Promise<StudentPage>;
  getStudent(id: string): Promise<StudentProfile | null>;
  createStudent(input: StudentInput): Promise<StudentProfile>;
  updateStudent(id: string, input: StudentInput): Promise<StudentProfile>;
  deleteStudent(id: string): Promise<void>;
  deactivateStudent(id: string, reason: string): Promise<void>;
  getAttendance(id: string): Promise<StudentAttendance | null>;
  getResults(id: string): Promise<StudentResults | null>;
  getFees(id: string): Promise<StudentFees | null>;
  getDocuments(id: string): Promise<StudentDocument[]>;
  getActivity(id: string): Promise<StudentActivity[]>;
  getNextAdmissionNo(): Promise<string>;
  importStudents(rows: ImportRow[], target: ImportTarget, onProgress: (done: number) => void): Promise<ImportResult>;
  getPromotionCandidates(scope: PromotionScope): Promise<PromotionCandidate[]>;
  promoteStudents(payload: PromotionPayload): Promise<PromotionResult>;
  getIdCardData(ids: string[]): Promise<IdCardData[]>;
  /** Downloads a CSV of the students matching the query (ignores paging). */
  exportStudents(query: StudentListQuery): Promise<void>;
}
