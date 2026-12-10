import { Archive, Eye, KeyRound, MessageSquare, NotebookPen, Pencil, Smartphone } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { commPaths } from "@/components/communication/meta";
import { CardMenu } from "@/components/ui/card";
import type { GuardianRow } from "@/types/parents";

export interface ParentRowHandlers {
  onView: (row: GuardianRow) => void;
  onInvite: (rows: GuardianRow[]) => void;
  onReset: (row: GuardianRow) => void;
  onNote: (row: GuardianRow) => void;
  onArchive: (rows: GuardianRow[]) => void;
}

/** One ⋮ menu per parent row: the row itself opens the quick view. */
export function ParentRowActions({ row, handlers }: { row: GuardianRow; handlers: ParentRowHandlers }) {
  const navigate = useNavigate();
  return (
    <CardMenu
      label={`Actions for ${row.name}`}
      items={[
        { label: "View", icon: Eye, onSelect: () => handlers.onView(row) },
        { label: "Edit", icon: Pencil, permission: "parents.edit", onSelect: () => navigate(`/parents/${row.id}/edit`) },
        { label: "Message", icon: MessageSquare, permission: "communication.create", onSelect: () => navigate(commPaths.compose({ type: "message", to: `people:${row.id}` })) },
        ...(row.app === "not-invited" ? [{ label: "Invite to app", icon: Smartphone, permission: "users.create" as const, onSelect: () => handlers.onInvite([row]) }] : []),
        ...(row.accountId ? [{ label: "Reset app password", icon: KeyRound, permission: "users.edit" as const, onSelect: () => handlers.onReset(row) }] : []),
        { label: "Add note", icon: NotebookPen, onSelect: () => handlers.onNote(row) },
        { label: "Archive", icon: Archive, tone: "danger" as const, permission: "parents.delete", onSelect: () => handlers.onArchive([row]) },
      ]}
    />
  );
}
