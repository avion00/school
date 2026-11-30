import { Ban, CreditCard, Eye, Pencil, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { usePermissions } from "@/components/access/useAccess";
import { CardMenu } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import type { StudentRow } from "@/types/student";

/** 👁 ✎ ⋮ for one row. */
export function StudentRowActions({ row, onDelete, onDeactivate }: { row: StudentRow; onDelete: () => void; onDeactivate: () => void }) {
  const navigate = useNavigate();
  const { check } = usePermissions();
  const mayEdit = check("students.edit", { studentId: row.id, sectionId: row.sectionId });
  return (
    <>
      <IconButton icon={Eye} label={`View ${row.name}`} size="sm" onClick={() => navigate(`/students/${row.id}`)} />
      {mayEdit && <IconButton icon={Pencil} label={`Edit ${row.name}`} size="sm" onClick={() => navigate(`/students/${row.id}/edit`)} />}
      <CardMenu
        label={`More actions for ${row.name}`}
        items={[
          { label: "View profile", icon: Eye, onSelect: () => navigate(`/students/${row.id}`) },
          { label: "Edit", icon: Pencil, permission: "students.edit", onSelect: () => navigate(`/students/${row.id}/edit`) },
          { label: "Generate ID card", icon: CreditCard, permission: "students.export", onSelect: () => navigate(`/students/id-cards?ids=${row.id}`) },
          ...(row.status === "active" ? [{ label: "Deactivate", icon: Ban, onSelect: onDeactivate, tone: "danger" as const, permission: "students.edit" as const }] : []),
          { label: "Delete", icon: Trash2, onSelect: onDelete, tone: "danger" as const, permission: "students.delete" },
        ]}
      />
    </>
  );
}
