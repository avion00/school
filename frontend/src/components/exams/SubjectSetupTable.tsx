import { useMemo } from "react";

import { SubjectDot } from "@/components/timetable/LessonBlock";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Switch } from "@/components/ui/switch";
import type { ExamSubjectSetup, SubjectRefLite } from "@/types/exam";

import { formatDuration, parseDuration } from "./meta";

type Field = "theoryFM" | "practicalFM" | "passTheory" | "duration";

const toNumber = (v: string) => {
  const n = Number(v.trim());
  return v.trim() !== "" && Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};

/** What's wrong with a row (shown on the cell). */
function setupError(r: ExamSubjectSetup, field: Field): string | undefined {
  if (field === "passTheory" && r.passTheory > r.theoryFM) return "Pass marks are above full marks";
  if (field === "practicalFM" && r.passPractical > r.practicalFM) return "Practical pass marks are above full marks";
  if (field === "theoryFM" && r.theoryFM + r.practicalFM === 0) return "Full marks can't be 0";
  if (field === "duration" && (r.duration < 30 || r.duration > 240)) return "Between 30 minutes and 4 hours";
  return undefined;
}

/**
 * One class's papers: theory / practical full marks, theory pass marks
 * (practical pass marks follow at 35%), duration and whether the subject is in
 * the exam. Values are edited in place (Enter or leaving the cell saves; Esc
 * undoes); errors show on the cell.
 */
export function SubjectSetupTable({
  rows,
  subjects,
  onChange,
  caption,
}: {
  rows: ExamSubjectSetup[];
  subjects: SubjectRefLite[];
  onChange: (row: ExamSubjectSetup) => void;
  caption: string;
}) {
  const name = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const label = (id: string) => name.get(id)?.fullName ?? name.get(id)?.name ?? id;
  const editable = (key: Field, header: string, title: string): DataTableColumn<ExamSubjectSetup> => ({
    key,
    header,
    align: "center",
    width: "w-[14%]",
    render: (r) => <span className="tabular">{key === "duration" ? formatDuration(r.duration) : r[key]}</span>,
    cellError: (r) => setupError(r, key),
    edit: {
      label: title,
      value: (r) => (key === "duration" ? formatDuration(r.duration) : String(r[key])),
      onCommit: (r, v) => {
        const n = key === "duration" ? parseDuration(v) : toNumber(v);
        if (n === null) return;
        // Practical pass marks follow the practical full marks (35%).
        if (key === "practicalFM") onChange({ ...r, practicalFM: n, passPractical: Math.ceil(n * 0.35) });
        else onChange({ ...r, [key]: n });
      },
    },
  });
  const columns: DataTableColumn<ExamSubjectSetup>[] = [
    {
      key: "subject",
      header: "Subject",
      card: "title",
      width: "w-[30%]",
      render: (r) => (
        <span className="flex items-center gap-3 pl-1 text-fg">
          <SubjectDot colorIndex={name.get(r.subjectId)?.colorIndex ?? 10} />
          {label(r.subjectId)}
        </span>
      ),
    },
    editable("theoryFM", "Theory FM", "Theory full marks"),
    editable("practicalFM", "Practical FM", "Practical full marks"),
    editable("passTheory", "Pass Marks", "Theory pass marks"),
    editable("duration", "Duration", "Duration (e.g. 3h or 90m)"),
    {
      key: "include",
      header: "Include",
      card: "title",
      align: "center",
      width: "w-[14%]",
      render: (r) => (
        <span className="flex justify-center" onClick={(e) => e.stopPropagation()}>
          <Switch checked={r.included} onCheckedChange={(included) => onChange({ ...r, included })} aria-label={`Include ${label(r.subjectId)}`} />
        </span>
      ),
    },
  ];
  return (
    <DataTable
      empty={{ title: "No subjects chosen", description: "Pick classes first, then set marks for each subject." }} caption={caption}
      columns={columns}
      rows={rows}
      rowKey={(r) => `${r.classId}-${r.subjectId}`}
      rowLabel={(r) => label(r.subjectId)}
      editingRow={(r) => r.included}
      ruled
      editAppearance="ghost"
      density="tight"
      minWidth="min-w-[32rem]"
      cardsOnPhone
    />
  );
}
