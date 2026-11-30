import { SlidingTabs } from "@/components/motion";
import { isApproval, type NotificationCounts } from "@/api/notifications";
import type { AppNotification } from "@/api/types/notifications";

export type NotificationTab = "all" | "unread" | "urgent" | "approvals" | "fees" | "system" | "archived";

export function matchesTab(n: AppNotification, tab: NotificationTab): boolean {
  switch (tab) {
    case "all": return n.status !== "archived";
    case "unread": return n.status === "unread";
    case "urgent": return n.priority === "urgent" && n.status !== "archived";
    case "approvals": return isApproval(n) && n.status !== "archived";
    case "fees": return n.category === "Fees" && n.status !== "archived";
    case "system": return (n.category === "System" || n.category === "Security") && n.status !== "archived";
    case "archived": return n.status === "archived";
  }
}

export function NotificationTabs({
  counts, value, onValueChange,
}: {
  /** Per-tab totals from the server (GET /me/notifications/stats/). */
  counts?: NotificationCounts;
  value: NotificationTab;
  onValueChange: (v: NotificationTab) => void;
}) {
  const tabs: { value: NotificationTab; label: string }[] = [
    { value: "all", label: "All" },
    { value: "unread", label: "Unread" },
    { value: "urgent", label: "Urgent" },
    { value: "approvals", label: "Approvals" },
    { value: "fees", label: "Fees" },
    { value: "system", label: "System" },
    { value: "archived", label: "Archived" },
  ];

  const options = tabs.map((t) => ({
    value: t.value,
    label: counts ? `${t.label} (${counts[t.value]})` : t.label,
  }));

  return <SlidingTabs value={value} onValueChange={(v) => onValueChange(v as NotificationTab)} options={options} className="w-max" />;
}
