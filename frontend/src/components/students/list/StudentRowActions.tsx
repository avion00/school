import { Ban, CreditCard, Eye, Pencil, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { usePermissions } from "@/components/access/useAccess";
import { CardMenu } from "@/components/ui/card";
import type { StudentRow } from "@/types/student";

/** One ⋮ menu per student row: the row itself opens the profile, so the cell stays quiet. */
export function StudentRowActions({ row, onDelete, onDeactivate }: { row: StudentRow; onDelete: () => void; onDeactivate: () => void }) {
  const navigate = useNavigate();
  const { check } = usePermissions();
  const mayEdit = check("students.edit", { studentId: row.id, sectionId: row.sectionId });
  return (
    <CardMenu
      label={`Actions for ${row.name}`}
      items={[
        { label: "View profile", icon: Eye, onSelect: () => navigate(`/students/${row.id}`) },
        ...(mayEdit ? [{ label: "Edit", icon: Pencil, onSelect: () => navigate(`/students/${row.id}/edit`) }] : []),
        { label: "Generate ID card", icon: CreditCard, permission: "students.export", onSelect: () => navigate(`/students/id-cards?ids=${row.id}`) },
        ...(row.status === "active" ? [{ label: "Deactivate", icon: Ban, onSelect: onDeactivate, tone: "danger" as const, permission: "students.edit" as const }] : []),
        { label: "Delete", icon: Trash2, onSelect: onDelete, tone: "danger" as const, permission: "students.delete" },
      ]}
    />
  );
}
