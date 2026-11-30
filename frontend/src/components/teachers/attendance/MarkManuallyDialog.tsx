import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Textarea } from "@/components/ui/textarea";
import { useMarkAttendance } from "@/hooks/teachers/useTeachers";
import type { MarkAttendanceInput } from "@/types/teacher";

type Status = MarkAttendanceInput["status"];

const STATUSES: { value: Status; label: string }[] = [
  { value: "present", label: "Present" },
  { value: "late", label: "Late" },
  { value: "absent", label: "Absent" },
  { value: "leave", label: "On leave" },
];

/** Record a teacher's attendance by hand (forgot to scan, device down…). */
export function MarkManuallyDialog({
  open,
  onOpenChange,
  date,
  teachers,
  defaultTeacherId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  date: string;
  teachers: { id: string; name: string }[];
  defaultTeacherId?: string;
}) {
  const mark = useMarkAttendance();
  const [teacherId, setTeacherId] = useState("");
  const [status, setStatus] = useState<Status>("present");
  const [time, setTime] = useState("08:00");
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (open) {
      setTeacherId(defaultTeacherId ?? "");
      setStatus("present");
      setTime("08:00");
      setNote("");
      setTouched(false);
    }
  }, [open, defaultTeacherId]);

  const withTime = status === "present" || status === "late";
  const submit = () => {
    setTouched(true);
    if (!teacherId) return;
    const name = teachers.find((t) => t.id === teacherId)?.name ?? "Teacher";
    mark.mutate(
      { teacherId, date, status, checkIn: withTime ? time : null, note: note.trim() || undefined },
      {
        onSuccess: () => {
          toast.success(`${name} marked ${STATUSES.find((s) => s.value === status)?.label.toLowerCase()}.`);
          onOpenChange(false);
        },
        onError: () => toast.error("Couldn't save. Please try again."),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>Mark attendance manually</DialogTitle>
          <DialogDescription>The record is saved with the method “Manual”.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <FormField label="Teacher" required error={touched && !teacherId ? "Choose a teacher" : undefined}>
            <PremiumSelect value={teacherId} onChange={setTeacherId} options={teachers.map((t) => ({ value: t.id, label: t.name }))} placeholder="Select teacher" />
          </FormField>
          <FormField label="Status" required>
            <SegmentedControl options={STATUSES} value={status} onChange={setStatus} semantics="radio" size="sm" ariaLabel="Status" stretch />
          </FormField>
          {withTime && (
            <FormField label="Check-in time">
              <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </FormField>
          )}
          <FormField label="Note">
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Biometric device was offline" />
          </FormField>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button shape="pill" loading={mark.isPending} onClick={submit}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
