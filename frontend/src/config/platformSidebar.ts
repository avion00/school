import { Building2, ClipboardList, CreditCard, FileText, LayoutDashboard, LifeBuoy, LogOut, SlidersHorizontal } from "lucide-react";

import type { NavGroup } from "@/config/sidebarConfig";

/** The platform console's navigation. Pages marked "next step" show an empty state. */
export const platformSidebar: NavGroup[] = [
  {
    label: "Platform",
    items: [
      { to: "/platform", label: "Dashboard", icon: LayoutDashboard, activeOn: /^\/platform\/?$/ },
      { to: "/platform/schools", label: "Schools", icon: Building2 },
      { to: "/platform/billing", label: "Plans & Billing", icon: CreditCard },
      { to: "/platform/templates", label: "Templates", icon: FileText },
      { to: "/platform/support", label: "Support", icon: LifeBuoy },
      { to: "/platform/settings", label: "Platform Settings", icon: SlidersHorizontal },
      { to: "/platform/audit", label: "Audit", icon: ClipboardList },
    ],
  },
  { label: "General", items: [{ to: "/platform/logout", label: "Sign out", icon: LogOut, kind: "logout" }] },
];
