/** Schedule, Share and Save: the same dialogs on Run Report, the builder and My Reports. */
import { useState, type FormEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { RECIPIENT_CHOICES } from "@/lib/reports/recipients";
import type { FilterValues, ReportFormat, ReportScheduleEntry, ScheduleFrequency, ScheduleInput } from "@/types/reports";

import { FORMAT_LABEL } from "./meta";

const FREQUENCIES: { value: ScheduleFrequency; label: string }[] = [
  { value: "daily", label: "Every day" },
  { value: "weekly", label: "Every week" },
  { value: "monthly", label: "Every month" },
  { value: "term", label: "Every term" },
];

function CheckGroup<T extends string>({ legend, options, value, onChange }: { legend: string; options: { value: T; label: string }[]; value: T[]; onChange: (next: T[]) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-fg">{legend}</legend>
      <div className="grid grid-cols-2 gap-2">
        {options.map((o) => (
          <label key={o.value} className="flex items-center gap-2 text-sm text-fg">
            <Checkbox checked={value.includes(o.value)} onCheckedChange={(on) => onChange(on ? [...value, o.value] : value.filter((v) => v !== o.value))} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  pending,
  disabled,
  onSubmit,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  submitLabel: string;
  pending: boolean;
  disabled: boolean;
  onSubmit: () => void;
  children: ReactNode;
}) {
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!disabled) onSubmit();
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto rounded-card border-border bg-surface">
        <form className="space-y-4" noValidate onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {children}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" shape="pill" loading={pending} disabled={disabled}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const recipientOptions = (chosen: string[]) => [...new Set([...RECIPIENT_CHOICES, ...chosen])].map((r) => ({ value: r, label: r }));
const FORMAT_OPTIONS = (Object.keys(FORMAT_LABEL) as ReportFormat[]).map((value) => ({ value, label: FORMAT_LABEL[value] }));

/** Mount while open (`{open && <ScheduleDialog … />}`), so it starts from the report being edited. */
export function ScheduleDialog({
  reportId,
  reportName,
  filters,
  editing,
  pending,
  onClose,
  onSave,
}: {
  reportId: string;
  reportName: string;
  filters: FilterValues;
  editing?: ReportScheduleEntry | null;
  pending: boolean;
  onClose: () => void;
  onSave: (input: ScheduleInput) => void;
}) {
  const [name, setName] = useState(editing?.name ?? reportName);
  const [frequency, setFrequency] = useState<ScheduleFrequency>(editing?.frequency ?? "monthly");
  const [recipients, setRecipients] = useState<string[]>(editing?.recipients ?? ["Principal"]);
  const [formats, setFormats] = useState<ReportFormat[]>(editing?.formats ?? ["pdf"]);
  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={editing ? "Edit schedule" : "Schedule this report"}
      description={`${reportName} sends itself with the choices you have made.`}
      submitLabel="Save schedule"
      pending={pending}
      disabled={!name.trim() || !recipients.length || !formats.length}
      onSubmit={() => onSave({ id: editing?.id, name, reportId: editing?.reportId ?? reportId, filters: editing?.filters ?? filters, frequency, recipients, formats })}
    >
      <FormField label="Name" required>
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </FormField>
      <FormField label="How often">
        <PremiumSelect aria-label="How often" value={frequency} onChange={(v) => setFrequency(v as ScheduleFrequency)} options={FREQUENCIES} />
      </FormField>
      <CheckGroup legend="Send to" options={recipientOptions(recipients)} value={recipients} onChange={setRecipients} />
      <CheckGroup legend="As" options={FORMAT_OPTIONS} value={formats} onChange={setFormats} />
    </FormDialog>
  );
}

export function ShareDialog({ reportName, pending, onClose, onShare }: { reportName: string; pending: boolean; onClose: () => void; onShare: (sharedWith: string[]) => void }) {
  const [chosen, setChosen] = useState<string[]>([]);
  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} title="Share this report" description={`${reportName}, with the choices you have made.`} submitLabel="Share" pending={pending} disabled={!chosen.length} onSubmit={() => onShare(chosen)}>
      <CheckGroup legend="Share with" options={recipientOptions(chosen).filter((o) => o.value !== "All parents")} value={chosen} onChange={setChosen} />
    </FormDialog>
  );
}

export function SaveDialog({ suggested, pending, onClose, onSave }: { suggested: string; pending: boolean; onClose: () => void; onSave: (name: string) => void }) {
  const [name, setName] = useState(suggested);
  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} title="Save to My Reports" description="Your choices are remembered, so you can run it again in one step." submitLabel="Save" pending={pending} disabled={!name.trim()} onSubmit={() => onSave(name.trim())}>
      <FormField label="Name" required>
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </FormField>
    </FormDialog>
  );
}
