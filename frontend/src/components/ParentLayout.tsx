import { PortalLayout } from "@/components/layout/PortalLayout";
import { parentSidebar } from "@/config/sidebarConfig";

export function ParentLayout() {
  return <PortalLayout nav={parentSidebar} portal="parent" />;
}
