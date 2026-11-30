import { Ban, Trash2 } from "lucide-react";

import { usePermissions } from "@/components/access/useAccess";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";

/** Deactivate / Delete actions for a record's edit page ("Deactivate Teacher", "Delete Student"). */
export function DangerZoneCard({
  entity,
  onDeactivate,
  onDelete,
  canDeactivate,
  area,
}: {
  /** "Student", "Teacher"… used in the button labels. */
  entity: string;
  onDeactivate: () => void;
  onDelete: () => void;
  canDeactivate: boolean;
  /** Hides what the user may not do in this area. */
  area?: "students" | "teachers";
}) {
  const { check } = usePermissions();
  const mayDeactivate = canDeactivate && (!area || check(`${area}.edit`));
  const mayDelete = !area || check(`${area}.delete`);
  if (!mayDeactivate && !mayDelete) return null;
  return (
    <Callout
      tone="danger"
      title="Danger Zone"
      actions={
        <>
          {mayDeactivate && (
            <Button variant="outline" shape="pill" onClick={onDeactivate} className="border-danger/50 text-danger hover:bg-danger-soft">
              <Ban aria-hidden />
              Deactivate {entity}
            </Button>
          )}
          {mayDelete && (
            <Button variant="outline" shape="pill" onClick={onDelete} className="border-danger/50 text-danger hover:bg-danger-soft">
              <Trash2 aria-hidden />
              Delete {entity}
            </Button>
          )}
        </>
      }
    >
      These actions are permanent and cannot be undone.
    </Callout>
  );
}
