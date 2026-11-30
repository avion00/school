import { PortalLayout } from "@/components/layout/PortalLayout";
import { teacherSidebar } from "@/config/sidebarConfig";

export function TeacherLayout() {
  return <PortalLayout nav={teacherSidebar} portal="teacher" />;
}
