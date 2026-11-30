import { BookOpen, Briefcase, ClipboardList, GraduationCap, School, ShieldCheck, Star, UserCog, Users, Wallet, type LucideIcon } from "lucide-react";

import type { RoleColor } from "@/types/access";

const ROLE_ICON: Record<string, LucideIcon> = {
  "school-admin": ShieldCheck,
  principal: School,
  accountant: Wallet,
  "exam-coordinator": ClipboardList,
  "class-teacher": Star,
  teacher: BookOpen,
  staff: Briefcase,
  student: GraduationCap,
  parent: Users,
};
export const roleIcon = (id: string) => ROLE_ICON[id] ?? UserCog;

/** Icon tile colours (written out so Tailwind keeps them). */
export const ROLE_TILE: Record<RoleColor, string> = {
  "school-admin": "bg-role-school-admin-soft text-role-school-admin",
  principal: "bg-role-principal-soft text-role-principal",
  accountant: "bg-role-accountant-soft text-role-accountant",
  teacher: "bg-role-teacher-soft text-role-teacher",
  staff: "bg-role-staff-soft text-role-staff",
  student: "bg-role-student-soft text-role-student",
  parent: "bg-role-parent-soft text-role-parent",
};
