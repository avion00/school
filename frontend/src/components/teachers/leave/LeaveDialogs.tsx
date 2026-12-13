import { useEffect, useState } from "react";
import { FileText, XCircle } from "lucide-react";
import { toast } from "sonner";

import { LEAVE_TYPE } from "@/components/teachers/meta";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DateInput } from "@/components/ui/DateInput";
import { FileDropzone, FileRow } from "@/components/ui/FileDropzone";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Textarea } from "@/components/ui/textarea";
import { useAddLeave, useRejectLeave } from "@/hooks/teachers/useTeachers";
import { isoDay } from "@/lib/dates";
import type { LeaveRequest, LeaveType } from "@/types/teacher";
import { schoolName } from "@/services/branding";

const APPLICATION_ACCEPT = ".pdf,.jpg,.jpeg,.png";
const APPLICATION_MAX = 5 * 1024 * 1024;

const TYPES = (Object.keys(LEAVE_TYPE) as LeaveType[]).map((t) => ({ value: t, label: LEAVE_TYPE[t].label }));

/** Reject with an optional reason the teacher will see. */
export function RejectLeaveDialog({ leave, onOpenChange }: { leave: LeaveRequest | null; onOpenChange: (open: boolean) => void }) {
  const reject = useRejectLeave();
  const [reason, setReason] = useState("");
  useEffect(() => setReason(""), [leave]);
  return (
    <ConfirmDialog
      open={Boolean(leave)}
      onOpenChange={onOpenChange}
      variant="danger"
      icon={XCircle}
      title={`Reject ${leave?.teacherName ?? "this"}'s leave?`}
      description="They are notified with your reason."
      confirmLabel="Reject"
      loading={reject.isPending}
      onConfirm={() => {
        if (!leave) return;
        reject.mutate(
          { id: leave.id, reason },
          {
            onSuccess: () => toast.success(`Leave rejected. ${leave.teacherName} has been notified.`),
            onError: () => toast.error("Couldn't reject. Please try again."),
            onSettled: () => onOpenChange(false),
          },
        );
      }}
    >
      <label className="block text-sm font-medium text-fg" htmlFor="reject-reason">
        Reason (optional)
      </label>
      <Textarea id="reject-reason" className="mt-1.5" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Exam week — please choose other dates" />
    </ConfirmDialog>
  );
}

/** Record a leave request on a teacher's behalf. */
export function AddLeaveDialog({ open, onOpenChange, teachers }: { open: boolean; onOpenChange: (open: boolean) => void; teachers: { id: string; name: string }[] }) {
  const add = useAddLeave();
  const today = isoDay(new Date());
  const [teacherId, setTeacherId] = useState("");
  const [type, setType] = useState<LeaveType>("casual");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [reason, setReason] = useState("");
  const [application, setApplication] = useState<File | null>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (open) {
      setTeacherId("");
      setType("casual");
      setFrom(today);
      setTo(today);
      setReason("");
      setApplication(null);
      setTouched(false);
    }
  }, [open, today]);

  const errors = {
    teacher: !teacherId ? "Choose a teacher" : undefined,
    to: to < from ? "The end date is before the start" : undefined,
    reason: !reason.trim() ? "Add a short reason" : undefined,
    application: !application ? "Attach the leave application" : undefined,
  };
  const submit = () => {
    setTouched(true);
    if (errors.teacher || errors.to || errors.reason || !application) return;
    const attachment = { name: application.name, kind: /\.pdf$/i.test(application.name) ? ("pdf" as const) : ("image" as const), size: application.size, url: URL.createObjectURL(application) };
    add.mutate(
      { teacherId, type, from, to, reason: reason.trim(), attachment },
      {
        onSuccess: (l) => {
          toast.success(`Leave request added for ${l.teacherName}.`, { description: "It's waiting for approval." });
          onOpenChange(false);
        },
        onError: () => toast.error("Couldn't add the leave. Please try again."),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>Add leave</DialogTitle>
          <DialogDescription>Record a leave request on a teacher's behalf.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <FormField label="Teacher" required error={touched ? errors.teacher : undefined}>
            <PremiumSelect value={teacherId} onChange={setTeacherId} options={teachers.map((t) => ({ value: t.id, label: t.name }))} placeholder="Select teacher" />
          </FormField>
          <FormField label="Type" required>
            <SegmentedControl options={TYPES} value={type} onChange={setType} semantics="radio" size="sm" ariaLabel="Leave type" stretch />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="From" required>
              <DateInput value={from} min={today} onChange={(e) => setFrom(e.target.value)} />
            </FormField>
            <FormField label="To" required error={touched ? errors.to : undefined}>
              <DateInput value={to} min={from} onChange={(e) => setTo(e.target.value)} />
            </FormField>
          </div>
          <FormField label="Reason" required error={touched ? errors.reason : undefined}>
            <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          </FormField>
          <FormField label="Leave application" required hint="The signed letter or a medical note." error={touched ? errors.application : undefined}>
            {application ? (
              <div className="rounded-tile border border-border p-3">
                <FileRow name={application.name} size={application.size} status="Attached" onRemove={() => setApplication(null)} />
              </div>
            ) : (
              <FileDropzone compact accept={APPLICATION_ACCEPT} maxBytes={APPLICATION_MAX} hint="PDF, JPG or PNG · Max 5 MB" onFiles={([f]) => setApplication(f)} onError={(m) => toast.error(m)} />
            )}
          </FormField>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button shape="pill" loading={add.isPending} onClick={submit}>
            Add Leave
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const POLICY = [
  ["Sick leave", "12 days a year. A medical note is needed for more than 2 days in a row."],
  ["Casual leave", "10 days a year, at most 3 in a row. Apply at least a day ahead."],
  ["Annual leave", "18 days a year, best taken during school holidays. Apply 2 weeks ahead."],
  ["Substitutes", "When leave is approved, every affected period gets a free colleague automatically — same department first, then anyone free. Unfilled periods are flagged."],
] as const;

export function LeavePolicyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" aria-hidden />
            Leave Policy
          </DialogTitle>
          <DialogDescription>{schoolName()} staff leave rules.</DialogDescription>
        </DialogHeader>
        <dl className="space-y-3">
          {POLICY.map(([k, v]) => (
            <div key={k} className="rounded-tile bg-surface-muted px-4 py-3">
              <dt className="text-sm font-semibold text-fg">{k}</dt>
              <dd className="mt-0.5 text-sm text-fg-muted">{v}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
