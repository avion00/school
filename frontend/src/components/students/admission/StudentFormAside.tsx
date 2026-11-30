import { CalendarDays, Clock, FileText, GraduationCap, IdCard, Lightbulb, Users } from "lucide-react";

import { formatDateDMY, STUDENT_STATUS } from "@/components/students/meta";
import { PersonAvatar } from "@/components/ui/avatar";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { InfoItem } from "@/components/ui/InfoItem";
import { StatusChip } from "@/components/ui/StatusChip";
import type { StudentProfile } from "@/types/student";
import { formatDateTime } from "@/lib/format";

/** Add Student: admission no., date, year, class & section, status. */
export function AdmissionSummaryCard({ admissionNo, admissionDate, year, classSection }: { admissionNo: string; admissionDate: string; year: string; classSection: string }) {
  return (
    <Card title="Admission Summary" icon={FileText} iconStyle="tile">
      <div className="grid grid-cols-2 gap-x-6 gap-y-5">
        <InfoItem size="lg" label="Admission No." value={admissionNo || <span className="text-base text-fg-muted">Assigned on save</span>} />
        <InfoItem size="lg" icon={CalendarDays} label="Admission Date" value={admissionDate ? formatDateDMY(admissionDate) : "—"} className="border-l border-border pl-6" />
        <InfoItem size="lg" icon={GraduationCap} label="Academic Year" value={year || "—"} />
        <InfoItem size="lg" icon={Users} label="Class & Section" value={classSection || "—"} className="border-l border-border pl-6" />
      </div>
      <div className="mt-5 flex items-center gap-4 rounded-tile bg-surface-muted px-4 py-3">
        <span className="text-sm font-medium text-fg">Status</span>
        <StatusChip tone="warning" size="md">
          <Clock className="h-4 w-4" aria-hidden />
          Draft
        </StatusChip>
      </div>
    </Card>
  );
}

export function AdmissionTip() {
  return (
    <Callout tone="tip" icon={Lightbulb}>
      Tip: Upload the birth certificate and previous school transfer certificate in step 4.
    </Callout>
  );
}

/** Edit Student: who this is. */
export function StudentMiniCard({ student }: { student: StudentProfile }) {
  const status = STUDENT_STATUS[student.status];
  return (
    <Card title="Student Card" icon={IdCard} iconStyle="tile">
      <div className="flex items-center gap-5">
        <PersonAvatar name={student.name} src={student.photoUrl} size="2xl" className="h-28 w-28" />
        <div className="min-w-0 space-y-1">
          <p className="truncate text-2xl font-semibold tracking-tight text-fg">{student.name}</p>
          <p className="text-fg-muted">
            {student.className} - {student.section ?? "—"}
          </p>
          {student.roll !== null && <p className="text-fg-muted">Roll No. : {student.roll}</p>}
          <StatusChip tone={status.tone} appearance="outline" size="md" dot className="mt-2">
            {status.label}
          </StatusChip>
        </div>
      </div>
    </Card>
  );
}

export function LastUpdatedCard({ student }: { student: StudentProfile }) {
  return (
    <Card title="Last Updated" icon={Clock} iconStyle="tile">
      <div className="flex items-center gap-4">
        <PersonAvatar name={student.updatedBy || "System"} size="xl" />
        <div className="min-w-0">
          <p className="text-sm text-fg-muted">Updated by</p>
          <p className="truncate font-medium text-fg">{student.updatedBy || "—"}</p>
          {student.updatedAt && (
            <p className="mt-1 flex items-center gap-2 text-sm text-fg-muted">
              <CalendarDays className="h-4 w-4" aria-hidden />
              {formatDateTime(student.updatedAt)}
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}
