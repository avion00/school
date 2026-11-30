import { Navigate, useLocation } from "react-router-dom";

import { getExamFacts } from "@/services/examService";

/**
 * Short routes without an exam (`/exams/routine`, old `/exams/marks-entry`…)
 * open the same page for the current exam, keeping the query string.
 */
export function ExamRedirect({ page }: { page: string }) {
  const { search } = useLocation();
  const facts = getExamFacts();
  // Marks, results and report cards open the exam that has marks; the rest the upcoming exam.
  const id = ["marks", "results", "report-cards"].includes(page) ? facts.markedExamId() : facts.currentExamId();
  return <Navigate to={id ? `/exams/${id}/${page}${search}` : "/exams/list"} replace />;
}
