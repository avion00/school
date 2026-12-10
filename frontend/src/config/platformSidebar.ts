import { Building2, ClipboardList, CreditCard, FileText, GraduationCap, HeartHandshake, KeyRound, LayoutDashboard, LifeBuoy, LogOut, SlidersHorizontal, UsersRound } from "lucide-react";

import type { NavGroup } from "@/config/sidebarConfig";

/**
 * The platform console's navigation. Pages marked "next step" show an empty
 * state. "People" (every school's records) is for the Super Admin only.
 */
export const platformSidebar: NavGroup[] = [
  {
    label: "Platform",
    items: [
      { to: "/platform", label: "Dashboard", icon: LayoutDashboard, activeOn: /^\/platform\/?$/ },
      { to: "/platform/schools", label: "Schools", icon: Building2 },
    ],
  },
  {
    label: "People",
    items: [
      { to: "/platform/students", label: "Students", icon: GraduationCap },
      { to: "/platform/teachers", label: "Teachers", icon: UsersRound },
      { to: "/platform/parents", label: "Parents", icon: HeartHandshake },
      { to: "/platform/users", label: "Users & logins", icon: KeyRound },
    ],
  },
  {
    label: "Platform settings",
    items: [
      { to: "/platform/billing", label: "Plans & Billing", icon: CreditCard },
      { to: "/platform/templates", label: "Templates", icon: FileText },
      { to: "/platform/support", label: "Support", icon: LifeBuoy },
      { to: "/platform/settings", label: "Platform Settings", icon: SlidersHorizontal },
      { to: "/platform/audit", label: "Audit", icon: ClipboardList },
    ],
  },
  { label: "General", items: [{ to: "/platform/logout", label: "Sign out", icon: LogOut, kind: "logout" }] },
];

/** The People group's label: shown only to whoever can manage schools. */
export const PLATFORM_PEOPLE_GROUP = "People";
