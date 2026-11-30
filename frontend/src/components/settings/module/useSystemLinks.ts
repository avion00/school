/** Pages that sit with Settings › System without being settings: activity and the audit log. */
import { History, ScrollText, type LucideIcon } from "lucide-react";

import { usePermissions } from "@/components/access/useAccess";

export interface SystemLink {
  id: "activity" | "audit";
  label: string;
  description: string;
  icon: LucideIcon;
  to: string;
}

export function useSystemLinks(): SystemLink[] {
  const { check } = usePermissions();
  const links: SystemLink[] = [{ id: "activity", label: "Activity", description: "What you did, and your recent sign-ins.", icon: History, to: "/activity" }];
  if (check("audit.view")) links.push({ id: "audit", label: "Audit Log", description: "Every change, approval and export.", icon: ScrollText, to: "/audit" });
  return links;
}
