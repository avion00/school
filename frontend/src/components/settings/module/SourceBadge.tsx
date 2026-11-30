import { StatusChip } from "@/components/ui/StatusChip";
import { useSession } from "@/components/access/useAccess";
import type { SettingSource } from "@/types/settings";

/** Where a value comes from: "School default", "Set for Teachers" or "Your preference". */
export function SourceBadge({ source, roleId }: { source: SettingSource; roleId?: string }) {
  const { roles } = useSession();
  if (source === "user") return <StatusChip tone="brand">Your preference</StatusChip>;
  if (source === "role") return <StatusChip tone="info">Set for {roles.find((r) => r.id === roleId)?.plural ?? "your role"}</StatusChip>;
  if (source === "platform") return <StatusChip tone="neutral">Platform default</StatusChip>;
  return <StatusChip tone="neutral">School default</StatusChip>;
}
