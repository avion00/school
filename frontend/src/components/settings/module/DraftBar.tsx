import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { toast } from "sonner";

import { withTwoStep } from "@/components/access/twoStep";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { UnsavedChangesBar } from "@/components/ui/UnsavedChangesBar";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import type { Permission } from "@/lib/access/permissions";
import { describeChange } from "@/lib/settings/diff";
import { settingDef, type SettingKey } from "@/lib/settings/schema";
import type { SettingChange } from "@/types/settings";

/** "Leave without saving?" while a section has changes. */
export function LeaveGuard({ dirty }: { dirty: boolean }) {
  const { blocker } = useUnsavedChangesGuard(dirty);
  return (
    <ConfirmDialog
      open={blocker.state === "blocked"}
      onOpenChange={(open) => !open && blocker.reset?.()}
      variant="danger"
      title="Leave without saving?"
      description="Your changes in this section will be lost."
      confirmLabel="Discard and leave"
      cancelLabel="Keep editing"
      onConfirm={() => blocker.proceed?.()}
    />
  );
}

/** Before → after for each change, and where the changes will show. */
export function ChangeSummary({ changes }: { changes: SettingChange[] }) {
  const affects = [...new Set(changes.flatMap((c) => settingDef(c.key as SettingKey)?.affects ?? []))];
  return (
    <div className="space-y-3">
      <ul className="max-h-52 space-y-2 overflow-y-auto">
        {changes.map((c) => {
          const said = describeChange(c);
          return (
            <li key={`${c.key}-${c.target}`} className="rounded-control bg-surface-muted px-3 py-2 text-sm">
              <span className="block font-medium text-fg">{said.label}</span>
              <span className="flex flex-wrap items-center gap-1.5 text-xs text-fg-muted">
                <span className="break-all">{said.before}</span>
                <ArrowRight aria-label="changes to" className="h-3 w-3 shrink-0" />
                <span className="break-all font-medium text-fg">{said.after}</span>
              </span>
            </li>
          );
        })}
      </ul>
      {affects.length > 0 && (
        <div className="text-sm text-fg">
          <p className="font-medium">This changes:</p>
          <ul className="mt-1 list-inside list-disc text-xs text-fg-muted">
            {affects.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export interface SavableDraft {
  dirty: boolean;
  changes: SettingChange[];
  errors: { message: string }[];
  needsConfirm: boolean;
  sensitive: boolean;
  saving: boolean;
  save: () => Promise<unknown>;
  discard: () => void;
}

/**
 * The save flow every section shares: the sticky bar, the confirm dialog with
 * the changes, the 2-step check for sensitive ones, the result message and the
 * guard against leaving with unsaved changes.
 */
export function DraftBar({
  draft,
  permission,
  confirmTitle = "Save these changes?",
  confirmDescription = "Each change is recorded in Change History.",
  successMessage = "Changes saved.",
  alwaysConfirm,
  saveLabel,
  onSaved,
}: {
  draft: SavableDraft;
  /** Needed for the 2-step check on sensitive changes. */
  permission?: Permission | null;
  confirmTitle?: string;
  confirmDescription?: string;
  successMessage?: string;
  alwaysConfirm?: boolean;
  /** Text of the save button ("Apply to everyone"). */
  saveLabel?: string;
  onSaved?: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState("");

  const run = () => {
    const go = () =>
      draft.save().then(
        () => {
          setConfirm(false);
          setResult(successMessage);
          toast.success(successMessage);
          onSaved?.();
        },
        (error: Error) => {
          setConfirm(false);
          setResult(error.message);
          toast.error(error.message);
        },
      );
    if (permission && draft.sensitive) {
      setConfirm(false);
      withTwoStep(permission, () => void go());
    } else void go();
  };

  const ask = () => {
    if (draft.errors.length) {
      setResult(draft.errors[0].message);
      toast.error(draft.errors[0].message);
      document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    if (alwaysConfirm || draft.needsConfirm) setConfirm(true);
    else run();
  };

  return (
    <>
      <p className="sr-only" aria-live="polite">
        {result}
      </p>
      <UnsavedChangesBar
        visible={draft.dirty}
        onDiscard={draft.discard}
        onSave={ask}
        saving={draft.saving}
        saveLabel={saveLabel}
        message={`${draft.changes.length} unsaved ${draft.changes.length === 1 ? "change" : "changes"}`}
      />
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} icon={Check} title={confirmTitle} description={confirmDescription} confirmLabel={saveLabel ?? "Save Changes"} loading={draft.saving} onConfirm={run}>
        <ChangeSummary changes={draft.changes} />
      </ConfirmDialog>
      <LeaveGuard dirty={draft.dirty} />
    </>
  );
}
