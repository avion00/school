import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { DURATIONS, MODE, MODES } from "@/components/parents/meetings/meetingMeta";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useMeetingSettings, useMeetingWrite } from "@/hooks/parents/useMeetings";
import { meetingsService } from "@/services/meetingsService";
import type { MeetingMode, MeetingSettings } from "@/types/meetings";

/** Header "Settings": what a new meeting starts with. Staff free times live in Visits & Appointments. */
export function MeetingSettingsDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const q = useMeetingSettings();
  const save = useMeetingWrite(meetingsService.saveSettings);
  const [draft, setDraft] = useState<MeetingSettings | null>(null);
  useEffect(() => {
    if (open && q.data) setDraft(q.data);
  }, [open, q.data]);
  const set = (patch: Partial<MeetingSettings>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  return (
    <Drawer
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Meeting settings"
      description="What every new meeting starts with. You can change them per meeting."
      widthClassName="sm:max-w-md"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" shape="pill" onClick={onClose}>
            Cancel
          </Button>
          <Button
            shape="pill"
            disabled={!draft || save.isPending}
            onClick={() =>
              draft &&
              save.mutate(draft, {
                onSuccess: () => {
                  toast.success("Settings saved");
                  onClose();
                },
                onError: () => toast.error("Couldn't save the settings."),
              })
            }
          >
            Save
          </Button>
        </div>
      }
    >
      {!draft ? (
        <div className="space-y-3 p-5">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : (
        <div className="space-y-5 p-5">
          <FormField label="Default length">
            <SegmentedControl options={DURATIONS.map((d) => ({ value: String(d), label: `${d} min` }))} value={String(draft.durationMin)} onChange={(v) => set({ durationMin: Number(v) })} ariaLabel="Default length" semantics="radio" />
          </FormField>
          <FormField label="Default way to meet">
            <SegmentedControl options={MODES.map((m) => ({ value: m, label: MODE[m].label }))} value={draft.mode} onChange={(v) => set({ mode: v as MeetingMode })} ariaLabel="Default way to meet" semantics="radio" variant="pills" />
          </FormField>
          <div className="divide-y divide-border/60 rounded-tile border border-border">
            {[
              { label: "Reminders", hint: "1 day and 1 hour before", key: "reminders" as const },
              { label: "Ask parent to confirm", hint: "They tap Yes in the app", key: "askConfirm" as const },
            ].map((row) => (
              <div key={row.key} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-fg">{row.label}</p>
                  <p className="text-xs text-fg-muted">{row.hint}</p>
                </div>
                <Switch checked={draft[row.key]} onCheckedChange={(v) => set({ [row.key]: v })} aria-label={row.label} />
              </div>
            ))}
          </div>
          <p className="text-sm text-fg-muted">
            Suggested times come from staff free hours.{" "}
            <Link to="/parents/visits?tab=availability" className="font-medium text-primary hover:underline">
              Set staff availability
            </Link>
          </p>
        </div>
      )}
    </Drawer>
  );
}
