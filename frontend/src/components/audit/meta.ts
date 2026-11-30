/** Icons and chip colours for audit entries. */
import { Ban, Check, Download, Eye, FilePlus2, KeyRound, LogIn, LogOut, PencilLine, Printer, RotateCcw, Settings2, ShieldCheck, Trash2, TriangleAlert, UserCog, type LucideIcon } from "lucide-react";

import type { ChipTone } from "@/components/ui/StatusChip";
import type { AuditEntry, AuditFieldChange, AuditKind } from "@/types/access";

export const KIND_ICON: Record<AuditKind, LucideIcon> = {
  create: FilePlus2,
  update: PencilLine,
  delete: Trash2,
  approve: Check,
  reject: Ban,
  "view-sensitive": Eye,
  export: Download,
  print: Printer,
  "sign-in": LogIn,
  "sign-out": LogOut,
  "sign-in-failed": TriangleAlert,
  "permission-change": UserCog,
  "settings-change": Settings2,
  revert: RotateCcw,
  "access-request": KeyRound,
  "access-grant": ShieldCheck,
  other: PencilLine,
};

export const KIND_TONE: Record<AuditKind, ChipTone> = {
  create: "brand",
  update: "info",
  delete: "danger",
  approve: "success",
  reject: "warning",
  "view-sensitive": "violet",
  export: "violet",
  print: "violet",
  "sign-in": "neutral",
  "sign-out": "neutral",
  "sign-in-failed": "danger",
  "permission-change": "warning",
  "settings-change": "info",
  revert: "warning",
  "access-request": "warning",
  "access-grant": "success",
  other: "neutral",
};

/** The field changes of an entry; older entries only carry one before and after. */
export function changesOf(entry: Pick<AuditEntry, "changes" | "before" | "after">): AuditFieldChange[] {
  if (entry.changes?.length) return [...entry.changes];
  return entry.before || entry.after ? [{ field: "value", label: "Value", before: entry.before, after: entry.after }] : [];
}
