import { StatusChip } from "@/components/ui/StatusChip";
import type { SchoolStatus } from "@/types/tenancy";

const STATUS: Record<SchoolStatus, { label: string; tone: "success" | "info" | "danger" | "neutral" }> = {
  active: { label: "Active", tone: "success" },
  trial: { label: "Trial", tone: "info" },
  suspended: { label: "Suspended", tone: "danger" },
  archived: { label: "Archived", tone: "neutral" },
};

export function SchoolStatusChip({ status }: { status: SchoolStatus }) {
  return <StatusChip tone={STATUS[status].tone}>{STATUS[status].label}</StatusChip>;
}
