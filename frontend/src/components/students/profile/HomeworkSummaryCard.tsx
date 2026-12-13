/** Student Profile › Overview: the student's homework record, read-only (from the shared homework store). */
import { useQuery } from "@tanstack/react-query";
import { NotebookPen } from "lucide-react";

import { Card } from "@/components/ui/card";
import { useFormat } from "@/hooks/useFormat";
import { homeworkService } from "@/services/homeworkService";

export function HomeworkSummaryCard({ studentId }: { studentId: string }) {
  const format = useFormat();
  const q = useQuery({ queryKey: ["homework", "student-stats", studentId], queryFn: () => homeworkService.getStudentStats(studentId), staleTime: 60_000 });
  const s = q.data;
  // Classes without homework in the system (or no access) show nothing.
  if (!s || s.assigned === 0) return null;
  const stats = [
    { label: "Assigned", value: format.number(s.assigned) },
    { label: "Handed in", value: format.percent(s.submittedPct), hint: `${s.submitted} of ${s.submitted + s.missing} due` },
    { label: "Late", value: format.percent(s.latePct), hint: `${s.late} late` },
    { label: "Missing", value: format.number(s.missing) },
    { label: "Average mark", value: s.avgMarkPct === null ? "—" : format.percent(s.avgMarkPct), hint: `${s.checked} checked` },
  ];
  return (
    <Card title="Homework" icon={NotebookPen} iconStyle="tile" subtitle="Submissions this year, from the student app">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map((x) => (
          <div key={x.label} className="rounded-tile bg-muted/50 p-3">
            <dt className="text-xs text-fg-muted">{x.label}</dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums text-fg">{x.value}</dd>
            {x.hint && <dd className="text-xs text-fg-muted">{x.hint}</dd>}
          </div>
        ))}
      </dl>
    </Card>
  );
}
