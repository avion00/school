import { useLocation, useNavigate } from "react-router-dom";

import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { useExamList } from "@/hooks/exams/useExams";

/**
 * Switches the exam in `/exams/:examId/...` and keeps the rest of the path
 * and the query (Routine of exam A → Routine of exam B).
 */
export function ExamSwitcher({ examId, className }: { examId: string; className?: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const exams = useExamList({ tab: "terminal" });
  const options = (exams.data ?? []).filter((e) => e.exam.status !== "draft").map((e) => ({ value: e.exam.id, label: e.exam.name.replace(" Exam", "") }));
  return (
    <PremiumSelect
      aria-label="Exam"
      size="pill"
      className={className ?? "w-48"}
      value={examId}
      options={options.length ? options : [{ value: examId, label: "Loading…" }]}
      onChange={(id) => navigate(`${location.pathname.replace(`/exams/${examId}`, `/exams/${id}`)}${location.search}`)}
    />
  );
}
