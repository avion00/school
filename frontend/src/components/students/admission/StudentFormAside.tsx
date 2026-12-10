import type { ReactNode } from "react";
import { CalendarDays, Clock, FileText, GraduationCap, IdCard, Lightbulb, Users, type LucideIcon } from "lucide-react";

import { STUDENT_STATUS } from "@/components/students/meta";
import { PersonAvatar } from "@/components/ui/avatar";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { InfoItem } from "@/components/ui/InfoItem";
import { StatusChip } from "@/components/ui/StatusChip";
import type { AcademicOptions, StudentProfile } from "@/types/student";
import { useFormat } from "@/hooks/useFormat";
import { cn } from "@/lib/utils";

import type { StudentFormValues } from "./studentFormSchema";
import { formatDateTime } from "@/lib/format";

type SummaryItem = { label: string; value: ReactNode; sub?: string; icon?: LucideIcon; wide?: boolean };

/** Whole years between a date of birth and today. */
function ageOf(dob: string): number | null {
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) age--;
  return age >= 0 ? age : null;
}

const has = (v: string | undefined | null): v is string => !!v && v.trim() !== "";

/** Two-column grid in the summary style; wide items take a full row, the second of a pair gets a hairline. */
function SummaryGrid({ items }: { items: SummaryItem[] }) {
  let col = 0;
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-5">
      {items.map((it) => {
        const second = !it.wide && col === 1;
        col = it.wide ? 0 : (col + 1) % 2;
        return (
          <InfoItem
            key={it.label}
            size="lg"
            icon={it.icon}
            label={it.label}
            value={
              <span className="min-w-0">
                <span className="block break-words">{it.value}</span>
                {it.sub && <span className="mt-1 block text-sm font-normal text-fg-muted">{it.sub}</span>}
              </span>
            }
            className={cn(it.wide && "col-span-2", second && "border-l border-border pl-4")}
          />
        );
      })}
    </div>
  );
}

/**
 * Add Student: admission no., date, year and class, then whatever has been
 * filled in so far. Nothing empty is shown.
 */
export function AdmissionSummaryCard({ values: v, academics, admissionNo }: { values: Partial<StudentFormValues>; academics: AcademicOptions | undefined; admissionNo: string }) {
  const format = useFormat();
  const name = [v.firstName, v.lastName].filter(has).map((x) => x.trim()).join(" ");
  const cls = academics?.classes.find((c) => c.id === v.classId)?.name;
  const section = academics?.sections.find((s) => s.id === v.sectionId)?.name;
  const year = academics?.years.find((y) => y.id === v.academicYearId)?.name;
  const age = has(v.dateOfBirth) ? ageOf(v.dateOfBirth) : null;
  const person = (label: string, n?: string, phone?: string, extra?: string): SummaryItem | null =>
    has(n) ? { label, value: n.trim(), sub: [extra, phone].filter(has).join(" · ") || undefined, wide: true } : null;
  const keep = (list: (SummaryItem | null | false | "" | undefined)[]) => list.filter((x): x is SummaryItem => !!x);

  const admission = keep([
    { label: "Admission No.", value: admissionNo || <span className="text-base text-fg-muted">Assigned on save</span> },
    has(v.admissionDate) && { label: "Admission Date", icon: CalendarDays, value: format.date(v.admissionDate) },
    has(year) && { label: "Academic Year", icon: GraduationCap, value: year },
    cls && { label: "Class & Section", icon: Users, value: `${cls}${section ? ` · ${section}` : ""}` },
    has(v.roll) && { label: "Roll No.", value: v.roll },
  ]);
  const student = keep([
    name && {
      label: "Student",
      value: v.photo?.url ? (
        <span className="flex items-center gap-3">
          <img src={v.photo.url} alt="" className="h-12 w-12 shrink-0 rounded-pill object-cover ring-2 ring-primary-soft" />
          <span className="min-w-0 break-words">{name}</span>
        </span>
      ) : (
        name
      ),
      wide: true,
    },
    has(v.dateOfBirth) && { label: "Date of Birth", value: format.date(v.dateOfBirth), sub: age !== null ? `${age} years old` : undefined },
    name && has(v.gender) && { label: "Gender", value: v.gender },
    has(v.bloodGroup) && { label: "Blood Group", value: v.bloodGroup },
    has(v.religion) && { label: "Religion", value: v.religion },
    has(v.phone) && { label: "Phone", value: v.phone, wide: true },
    has(v.email) && { label: "Email", value: v.email, wide: true },
    has(v.currentAddress) && { label: v.sameAddress ? "Address" : "Current Address", value: v.currentAddress, wide: true },
    !v.sameAddress && has(v.permanentAddress) && { label: "Permanent Address", value: v.permanentAddress, wide: true },
  ]);
  const family = keep([
    person("Father", v.fatherName, v.fatherPhone, v.fatherOccupation),
    person("Mother", v.motherName, v.motherPhone, v.motherOccupation),
    person("Guardian", v.guardianName, v.guardianPhone, v.guardianRelation),
    person("Emergency Contact", v.emergencyContactName, v.emergencyContactPhone),
  ]);
  const other = keep([
    has(v.previousSchool) && { label: "Previous School", value: v.previousSchool, wide: true },
    (v.documents?.length ?? 0) > 0 && { label: "Documents", value: `${v.documents!.length} attached`, sub: v.documents!.map((d) => d?.kind).filter(Boolean).join(", "), wide: true },
  ]);

  return (
    <Card title="Admission Summary" icon={FileText} iconStyle="tile">
      <div className="space-y-5">
        <SummaryGrid items={admission} />
        {[student, family, other].map((items, i) =>
          items.length ? (
            <div key={i} className="border-t border-border pt-5">
              <SummaryGrid items={items} />
            </div>
          ) : null,
        )}
        <div className="flex items-center gap-4 rounded-tile bg-surface-muted px-4 py-3">
          <span className="text-sm font-medium text-fg">Status</span>
          <StatusChip tone="warning" size="md">
            <Clock className="h-4 w-4" aria-hidden />
            Draft
          </StatusChip>
        </div>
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
