import { useState } from "react";
import { Ban, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { withTwoStep } from "@/components/access/twoStep";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Textarea } from "@/components/ui/textarea";
import { useDeactivateStudent, useDeleteStudents } from "@/hooks/students/useStudents";

/** The minimum a danger action needs to know about a student. */
export interface StudentRef {
  id: string;
  name: string;
}

/**
 * Deactivate (with a reason) and delete confirmations for one or more
 * students. Shared by the list row menu, the bulk bar and the edit page.
 */
export function useStudentDangerActions(options: { onDeleted?: () => void } = {}) {
  const del = useDeleteStudents();
  const deactivate = useDeactivateStudent();
  const [deleting, setDeleting] = useState<StudentRef[] | null>(null);
  const [deactivating, setDeactivating] = useState<StudentRef | null>(null);
  const [reason, setReason] = useState("");

  const dialogs = (
    <>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        variant="danger"
        icon={Trash2}
        title={deleting && deleting.length > 1 ? `Delete ${deleting.length} students?` : `Delete ${deleting?.[0]?.name ?? "student"}?`}
        description="Their profile, attendance and results will be removed. This cannot be undone."
        confirmLabel="Delete"
        loading={del.isPending}
        onConfirm={() => withTwoStep("students.delete", () => {
          const rows = deleting ?? [];
          del.mutate(rows.map((r) => r.id), {
            onSuccess: () => {
              toast.success(rows.length > 1 ? `${rows.length} students deleted.` : `${rows[0].name} deleted.`);
              options.onDeleted?.();
            },
            onError: () => toast.error("Couldn't delete. Please try again."),
            onSettled: () => setDeleting(null),
          });
        })}
      />
      <ConfirmDialog
        open={!!deactivating}
        onOpenChange={(o) => !o && setDeactivating(null)}
        variant="danger"
        icon={Ban}
        title={`Deactivate ${deactivating?.name ?? "student"}?`}
        description="They will move to the Inactive list and lose portal access. You can reactivate them later."
        confirmLabel="Deactivate"
        loading={deactivate.isPending}
        onConfirm={() => {
          const s = deactivating;
          if (!s) return;
          deactivate.mutate({ id: s.id, reason }, {
            onSuccess: () => toast.success(`${s.name} deactivated.`),
            onError: () => toast.error("Couldn't deactivate. Please try again."),
            onSettled: () => {
              setDeactivating(null);
              setReason("");
            },
          });
        }}
      >
        <label className="block text-sm font-medium text-fg" htmlFor="deactivate-reason">Reason (optional)</label>
        <Textarea id="deactivate-reason" className="mt-1.5" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Moved to another school" />
      </ConfirmDialog>
    </>
  );

  return { askDelete: setDeleting, askDeactivate: setDeactivating, dialogs };
}

