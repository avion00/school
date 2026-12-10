import { Ban, ClipboardList, Eye, MessageSquare, Pencil, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { CardMenu } from "@/components/ui/card";
import type { TeacherRow } from "@/types/teacher";

/** One ⋮ menu per teacher row: the row itself opens the profile, so the cell stays quiet. */
export function TeacherRowActions({ row, onDelete, onDeactivate }: { row: TeacherRow; onDelete: () => void; onDeactivate: () => void }) {
  const navigate = useNavigate();
  return (
    <CardMenu
      label={`Actions for ${row.name}`}
      items={[
        { label: "View profile", icon: Eye, onSelect: () => navigate(`/teachers/${row.id}`) },
        { label: "Edit", icon: Pencil, permission: "teachers.edit", onSelect: () => navigate(`/teachers/${row.id}/edit`) },
        { label: "Send message", icon: MessageSquare, permission: "communication.create", onSelect: () => navigate("/messages/new") },
        { label: "Assign classes", icon: ClipboardList, permission: "teachers.edit", onSelect: () => navigate(`/teachers/assignments?teacher=${row.id}`) },
        ...(row.status === "active" ? [{ label: "Deactivate", icon: Ban, onSelect: onDeactivate, tone: "danger" as const, permission: "teachers.edit" as const }] : []),
        { label: "Delete", icon: Trash2, onSelect: onDelete, tone: "danger" as const, permission: "teachers.delete" },
      ]}
    />
  );
}
