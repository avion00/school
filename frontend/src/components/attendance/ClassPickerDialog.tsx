import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { registerPath } from "@/components/attendance/meta";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/DateInput";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { attendanceToday, useAttendanceSections } from "@/hooks/attendance/useAttendance";

/**
 * "Take Attendance" / "Open Register": pick a class, section and date, then
 * open that class register.
 */
export function ClassPickerDialog({
  open,
  onOpenChange,
  date,
  defaultClassId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  date?: string;
  defaultClassId?: string;
}) {
  const navigate = useNavigate();
  const sections = useAttendanceSections();
  const today = attendanceToday();
  const [classId, setClassId] = useState("");
  const [section, setSection] = useState("A");
  const [day, setDay] = useState(date ?? today);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setClassId(defaultClassId && defaultClassId !== "all" ? defaultClassId : "");
    setSection("A");
    setDay(date ?? today);
    setTouched(false);
  }, [open, date, defaultClassId, today]);

  const classes = useMemo(() => {
    const seen = new Map<string, string>();
    for (const s of sections.data ?? []) if (!seen.has(s.classId)) seen.set(s.classId, s.className);
    return [...seen.entries()].map(([value, label]) => ({ value, label }));
  }, [sections.data]);
  const sectionOptions = (sections.data ?? []).filter((s) => s.classId === classId).map((s) => ({ value: s.section, label: `Section ${s.section}` }));
  const teacher = (sections.data ?? []).find((s) => s.classId === classId && s.section === section)?.teacher;

  const submit = () => {
    setTouched(true);
    if (!classId) return;
    onOpenChange(false);
    navigate(registerPath(classId, section, day));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>Open a class register</DialogTitle>
          <DialogDescription>Auto-marked check-ins are already in; you only confirm the exceptions.</DialogDescription>
        </DialogHeader>
        {sections.isPending ? (
          <div className="space-y-4" aria-hidden>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : (
          <div className="space-y-4">
            <FormField label="Class" required error={touched && !classId ? "Choose a class" : undefined}>
              <PremiumSelect value={classId} onChange={(v) => setClassId(v)} options={classes} placeholder="Select class" aria-label="Class" />
            </FormField>
            {classId && sectionOptions.length > 0 && (
              <FormField label="Section" hint={teacher ? `Class teacher: ${teacher.name}` : undefined}>
                <SegmentedControl options={sectionOptions} value={section} onChange={setSection} semantics="radio" size="sm" ariaLabel="Section" stretch />
              </FormField>
            )}
            <FormField label="Date">
              <DateInput value={day} max={today} onChange={(e) => setDay(e.target.value || today)} />
            </FormField>
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button shape="pill" onClick={submit} disabled={sections.isPending}>
            Open Register
            <ArrowRight aria-hidden />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
