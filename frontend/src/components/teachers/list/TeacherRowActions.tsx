import { Ban, ClipboardList, Eye, MessageSquare, Pencil, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { usePermissions } from "@/components/access/useAccess";
import { CardMenu } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import type { TeacherRow } from "@/types/teacher";

/** 👁 ✎ 💬 ⋮ for one teacher row. */
export function TeacherRowActions({ row, onDelete, onDeactivate }: { row: TeacherRow; onDelete: () => void; onDeactivate: () => void }) {
  const navigate = useNavigate();
  const { check } = usePermissions();
  return (
    <>
      <IconButton icon={Eye} label={`View ${row.name}`} size="sm" onClick={() => navigate(`/teachers/${row.id}`)} />
      {check("teachers.edit") && <IconButton icon={Pencil} label={`Edit ${row.name}`} size="sm" onClick={() => navigate(`/teachers/${row.id}/edit`)} />}
      {check("communication.create") && <IconButton icon={MessageSquare} label={`Message ${row.name}`} size="sm" className="hidden lg:inline-flex" onClick={() => navigate("/messages/new")} />}
      <CardMenu
        label={`More actions for ${row.name}`}
        items={[
          { label: "View profile", icon: Eye, onSelect: () => navigate(`/teachers/${row.id}`) },
          { label: "Assign classes", icon: ClipboardList, permission: "teachers.edit", onSelect: () => navigate(`/teachers/assignments?teacher=${row.id}`) },
          ...(row.status === "active" ? [{ label: "Deactivate", icon: Ban, onSelect: onDeactivate, tone: "danger" as const, permission: "teachers.edit" as const }] : []),
          { label: "Delete", icon: Trash2, onSelect: onDelete, tone: "danger" as const, permission: "teachers.delete" },
        ]}
      />
    </>
  );
}
