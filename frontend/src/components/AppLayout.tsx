import { PortalLayout } from "@/components/layout/PortalLayout";
import { schoolAdminSidebar } from "@/config/sidebarConfig";

export function AppLayout() {
  return <PortalLayout nav={schoolAdminSidebar} portal="admin" />;
}
