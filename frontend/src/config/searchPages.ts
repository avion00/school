/** Every page search can jump to: the sidebar's pages plus the utility pages. */
import { schoolAdminSidebar, type NavItem } from "@/config/sidebarConfig";

export interface SearchPageEntry {
  to: string;
  name: string;
  parent: string;
  keywords?: string[];
}

const flatten = (items: NavItem[], parent: string): SearchPageEntry[] =>
  items.flatMap((item) => [
    ...(item.kind !== "logout" && item.to.startsWith("/") && !item.children?.some((c) => c.to === item.to) ? [{ to: item.to, name: item.label, parent }] : []),
    ...(item.children ? flatten(item.children, item.label) : []),
  ]);

const UTILITY: SearchPageEntry[] = [
  { to: "/notifications", name: "Notifications", parent: "Utilities", keywords: ["alerts", "approvals"] },
  { to: "/activity", name: "My Activity", parent: "Utilities", keywords: ["history", "sign-ins"] },
  { to: "/audit", name: "Audit Log", parent: "Utilities", keywords: ["history", "changes", "integrity"] },
];

export const NAV_ITEMS: SearchPageEntry[] = [...new Map([...schoolAdminSidebar.flatMap((g) => flatten(g.items, g.label)), ...UTILITY].map((p) => [p.to, p])).values()];
