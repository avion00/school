import { formatDate as formatSchoolDate } from "@/lib/format";
import {
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  GraduationCap,
  IndianRupee,
  Megaphone,
  PencilLine,
  UserPlus,
  type LucideIcon,
} from "lucide-react";

import type { ChipTone } from "@/components/ui/StatusChip";
import type { FeeState, PromotionAction, PromotionCandidate, StudentActivityKind, StudentStatus } from "@/types/student";

/** How student values look everywhere in the module (one source of truth). */

export const STUDENT_STATUS: Record<StudentStatus, { label: string; tone: ChipTone }> = {
  active: { label: "Active", tone: "success" },
  inactive: { label: "Inactive", tone: "danger" },
  left: { label: "Left", tone: "neutral" },
  transferred: { label: "Transferred", tone: "info" },
  graduated: { label: "Graduated", tone: "violet" },
  suspended: { label: "Suspended", tone: "warning" },
};

export const FEE_STATE: Record<FeeState, { label: string; tone: ChipTone; appearance: "soft" | "outline" }> = {
  paid: { label: "Paid", tone: "success", appearance: "soft" },
  due: { label: "Due", tone: "warning", appearance: "soft" },
  overdue: { label: "Overdue", tone: "danger", appearance: "outline" },
};

export const ACTIVITY_META: Record<StudentActivityKind, { icon: LucideIcon; tone: ChipTone }> = {
  admission: { icon: UserPlus, tone: "success" },
  attendance: { icon: CalendarCheck, tone: "info" },
  fee: { icon: IndianRupee, tone: "success" },
  result: { icon: GraduationCap, tone: "orange" },
  library: { icon: BookOpen, tone: "info" },
  status: { icon: Megaphone, tone: "violet" },
  promotion: { icon: CheckCircle2, tone: "brand" },
  profile: { icon: PencilLine, tone: "neutral" },
};

/** "08A012": class number (2 digits) + section + roll (3 digits), as in the list design. */
export function rollCode(className: string, section: string | null, roll: number | null): string {
  if (roll === null) return "—";
  const cls = className.replace(/\D/g, "").padStart(2, "0");
  return `${cls}${section ?? ""}${String(roll).padStart(3, "0")}`;
}

/** "23 Nov 2025" in the school's date format. */
export const formatDate = (iso: string) => formatSchoolDate(iso);
export const formatDateDMY = formatDate;

/** Default promotion suggestion: failed students repeat the year, everyone else moves up. */
export const suggestAction = (c: Pick<PromotionCandidate, "result">): PromotionAction => (c.result === "fail" ? "retain" : "promote");
