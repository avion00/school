import { useState } from "react";
import { Ban, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { withTwoStep } from "@/components/access/twoStep";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { useDeactivateTeachers, useDeleteTeachers } from "@/hooks/teachers/useTeachers";

/** The minimum a danger action needs to know about a teacher. */
export interface TeacherRef {
  id: string;
  name: string;
}

const plural = (rows: TeacherRef[], one: string) => (rows.length > 1 ? `${rows.length} teachers` : rows[0]?.name ?? one);

/**
 * Deactivate and delete confirmations for one or more teachers. Shared by the
 * list row menu, the bulk bar and the edit page's Danger Zone.
 */
export function useTeacherDangerActions(options: { onDone?: () => void } = {}) {
  const del = useDeleteTeachers();
  const deactivate = useDeactivateTeachers();
  const [deleting, setDeleting] = useState<TeacherRef[] | null>(null);
  const [deactivating, setDeactivating] = useState<TeacherRef[] | null>(null);

  const dialogs = (
    <>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        variant="danger"
        icon={Trash2}
        title={`Delete ${plural(deleting ?? [], "teacher")}?`}
        description="Their profile, attendance and leave history will be removed and their classes become unassigned. This cannot be undone."
        confirmLabel="Delete"
        loading={del.isPending}
        onConfirm={() => withTwoStep("teachers.delete", () => {
          const rows = deleting ?? [];
          del.mutate(rows.map((r) => r.id), {
            onSuccess: () => {
              toast.success(`${plural(rows, "Teacher")} deleted.`);
              options.onDone?.();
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
        title={`Deactivate ${plural(deactivating ?? [], "teacher")}?`}
        description="They move to the Inactive list, lose portal access and their classes become unassigned (Auto-assign can fill them). You can reactivate them later."
        confirmLabel="Deactivate"
        loading={deactivate.isPending}
        onConfirm={() => {
          const rows = deactivating ?? [];
          deactivate.mutate(rows.map((r) => r.id), {
            onSuccess: () => {
              toast.success(`${plural(rows, "Teacher")} deactivated.`);
              options.onDone?.();
            },
            onError: () => toast.error("Couldn't deactivate. Please try again."),
            onSettled: () => setDeactivating(null),
          });
        }}
      />
    </>
  );

  return { askDelete: setDeleting, askDeactivate: setDeactivating, dialogs };
}
