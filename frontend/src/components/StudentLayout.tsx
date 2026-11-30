import { PortalLayout } from "@/components/layout/PortalLayout";
import { studentSidebar } from "@/config/sidebarConfig";

export function StudentLayout() {
  return <PortalLayout nav={studentSidebar} portal="student" />;
}
