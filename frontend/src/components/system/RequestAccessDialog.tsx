import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/DateInput";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Textarea } from "@/components/ui/textarea";
import type { Permission } from "@/lib/access/permissions";
import { ACCESS_TODAY } from "@/services/accessSession";
import { accessRequestService } from "@/services/accessRequestService";
import type { AccessDuration } from "@/types/accessRequest";

const DURATIONS: { value: AccessDuration; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "week", label: "7 days" },
  { value: "until", label: "Until date" },
  { value: "permanent", label: "Permanent" },
];

/** Ask the people responsible for a module to let you in. */
export function RequestAccessDialog({ open, onOpenChange, permission, what, route }: { open: boolean; onOpenChange: (open: boolean) => void; permission: Permission; what: string; route: string }) {
  const [reason, setReason] = useState("");
  const [duration, setDuration] = useState<AccessDuration>("week");
  const [until, setUntil] = useState(ACCESS_TODAY);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await accessRequestService.request({ permission, what, route, reason, duration, until: duration === "until" ? until : null });
      onOpenChange(false);
      setReason("");
      toast.success("Request sent.", { description: "You'll be told when it is answered." });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The request couldn't be sent.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md bg-surface">
        <DialogHeader>
          <DialogTitle>Request access</DialogTitle>
          <DialogDescription>{what}. Your request goes to the School Admin and whoever runs this module.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <FormField label="Why do you need it?" required error={error || undefined}>
            <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: preparing the class fee follow-up" />
          </FormField>
          <div className="space-y-1.5">
            <p id="access-duration" className="text-sm font-medium text-fg">
              For how long?
            </p>
            <SegmentedControl semantics="radio" ariaLabel="For how long" value={duration} onChange={setDuration} options={DURATIONS} stretch />
          </div>
          {duration === "until" && (
            <FormField label="Last day">
              <DateInput value={until} min={ACCESS_TODAY} onChange={(e) => setUntil(e.target.value)} />
            </FormField>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" shape="pill" loading={busy}>
              Send request
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
