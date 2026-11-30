import {
  BarChart3,
  BookOpen,
  Calculator,
  CalendarDays,
  CheckCircle2,
  FileText,
  FlaskConical,
  Globe2,
  IndianRupee,
  Megaphone,
  Monitor,
  UserPlus,
  type LucideIcon,
} from "lucide-react";

import type { SegmentOption } from "@/components/ui/SegmentedControl";
import type { ChipTone } from "@/components/ui/StatusChip";
import type {
  ActivityKind,
  AdmissionStatus,
  AdmissionTag,
  ApprovalKind,
  EventTone,
  NoticeCategory,
  PaymentMethod,
  SubjectIcon,
  TeacherStatus,
  TimeRange,
} from "@/types/dashboard";

/**
 * How dashboard entities look: domain value → label / chip tone / icon.
 * One place, so the same status always reads the same way everywhere.
 */

export const TEACHER_STATUS: Record<TeacherStatus, { label: string; tone: ChipTone }> = {
  present: { label: "Present", tone: "success" },
  on_leave: { label: "On Leave", tone: "warning" },
  late: { label: "Late", tone: "danger" },
  absent: { label: "Absent", tone: "neutral" },
};

export const ADMISSION_STATUS: Record<AdmissionStatus, { label: string; tone: ChipTone }> = {
  admitted: { label: "Admitted", tone: "brand" },
  pending: { label: "Pending", tone: "neutral" },
  rejected: { label: "Rejected", tone: "danger" },
};

export const ADMISSION_TAG: Record<AdmissionTag, string> = {
  new: "New Student",
  scholarship: "Scholarship",
  transfer: "Transfer",
  sibling: "Sibling",
};

export const PAYMENT_METHOD: Record<PaymentMethod, ChipTone> = {
  Cash: "success",
  Bank: "info",
  eSewa: "success",
  Khalti: "violet",
  Fonepay: "orange",
  ConnectIPS: "info",
  Cheque: "neutral",
};

export const APPROVAL_KIND: Record<ApprovalKind, { icon: LucideIcon; tone: ChipTone }> = {
  leave: { icon: CalendarDays, tone: "brand" },
  marks: { icon: FileText, tone: "violet" },
  admission: { icon: UserPlus, tone: "orange" },
};

export const ACTIVITY_KIND: Record<ActivityKind, { icon: LucideIcon; tone: ChipTone }> = {
  attendance: { icon: CheckCircle2, tone: "success" },
  fee: { icon: IndianRupee, tone: "info" },
  notice: { icon: Megaphone, tone: "violet" },
  result: { icon: BarChart3, tone: "orange" },
};

export const NOTICE_CATEGORY: Record<NoticeCategory, string> = {
  holiday: "bg-primary",
  meeting: "bg-info",
  event: "bg-accent-orange",
  general: "bg-fg-muted",
};

export const EVENT_TONE: Record<EventTone, ChipTone> = { brand: "brand", info: "info", violet: "violet" };

export const SUBJECT_ICON: Record<SubjectIcon, LucideIcon> = {
  math: Calculator,
  science: FlaskConical,
  language: BookOpen,
  social: Globe2,
  computer: Monitor,
};

export const RANGE_OPTIONS: SegmentOption<TimeRange>[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
];
