import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { TrendingDown, TrendingUp } from "lucide-react";

import { cn } from "@/lib/utils";

/** Attendance statuses, coloured by the --color-present/late/absent/excused/holiday tokens. */
export type AttendanceChipTone = "present" | "late" | "absent" | "excused" | "holiday";

/** Exam lifecycle statuses (--color-exam-*). */
export type ExamChipTone = "exam-draft" | "exam-in-progress" | "exam-pending-review" | "exam-approved" | "exam-redo" | "exam-published" | "exam-locked";

/** Grades A+ … NG (--color-grade-*). */
export type GradeChipTone = "grade-a-plus" | "grade-a" | "grade-b-plus" | "grade-b" | "grade-c-plus" | "grade-c" | "grade-d" | "grade-ng";

export type ChipTone = "success" | "warning" | "danger" | "info" | "neutral" | "brand" | "violet" | "orange" | "ai" | AttendanceChipTone;

/** Fees & Finance statuses (--color-fin-*). */
export type FinanceChipTone = "fin-paid" | "fin-partial" | "fin-due" | "fin-overdue" | "fin-void" | "fin-pending";

/** Every StatusChip tone: the shared ones plus exam, grade and finance statuses (chips only). */
/** Communication: channels, message statuses, event categories, urgent / emergency (--color-ch-*, msg-*, evt-*). */
export type CommChipTone = "ch-app" | "ch-sms" | "ch-email" | "ch-voice" | "msg-draft" | "msg-queued" | "msg-scheduled" | "msg-sending" | "msg-sent" | "msg-delivered" | "msg-read" | "msg-acted" | "msg-failed" | "evt-academic" | "evt-exams" | "evt-sports" | "evt-cultural" | "evt-meeting" | "evt-holiday" | "urgent" | "emergency";

/** Account roles (--color-role-*). */
export type RoleChipTone = "role-school-admin" | "role-principal" | "role-accountant" | "role-teacher" | "role-staff" | "role-student" | "role-parent";

export type StatusChipTone = ChipTone | ExamChipTone | GradeChipTone | FinanceChipTone | CommChipTone | RoleChipTone;

/**
 * Small rounded status label.
 *  - soft (default): tinted background, toned text   → "Present", "On Leave", "Late", "eSewa"
 *  - solid: filled                                   → "Admitted"
 *  - outline: tinted background + border             → "New Student", "Scholarship"
 */
const statusChipVariants = cva(
  "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-pill font-medium leading-none",
  {
    variants: {
      tone: { success: "", warning: "", danger: "", info: "", neutral: "", brand: "", violet: "", orange: "", ai: "", present: "", late: "", absent: "", excused: "", holiday: "", "exam-draft": "", "exam-in-progress": "", "exam-pending-review": "", "exam-approved": "", "exam-redo": "", "exam-published": "", "exam-locked": "", "grade-a-plus": "", "grade-a": "", "grade-b-plus": "", "grade-b": "", "grade-c-plus": "", "grade-c": "", "grade-d": "", "grade-ng": "", "fin-paid": "", "fin-partial": "", "fin-due": "", "fin-overdue": "", "fin-void": "", "fin-pending": "", "ch-app": "", "ch-sms": "", "ch-email": "", "ch-voice": "", "msg-draft": "", "msg-queued": "", "msg-scheduled": "", "msg-sending": "", "msg-sent": "", "msg-delivered": "", "msg-read": "", "msg-acted": "", "msg-failed": "", "evt-academic": "", "evt-exams": "", "evt-sports": "", "evt-cultural": "", "evt-meeting": "", "evt-holiday": "", "urgent": "", "emergency": "", "role-school-admin": "", "role-principal": "", "role-accountant": "", "role-teacher": "", "role-staff": "", "role-student": "", "role-parent": "" },
      appearance: { soft: "", solid: "", outline: "border" },
      size: {
        sm: "h-6 px-2.5 text-xs",
        md: "h-7 px-3 text-body",
      },
    },
    compoundVariants: [
      { appearance: "soft", tone: "role-school-admin", className: "bg-role-school-admin-soft text-role-school-admin" },
      { appearance: "solid", tone: "role-school-admin", className: "bg-role-school-admin text-primary-foreground" },
      { appearance: "outline", tone: "role-school-admin", className: "border-role-school-admin/30 bg-role-school-admin-soft text-role-school-admin" },
      { appearance: "soft", tone: "role-principal", className: "bg-role-principal-soft text-role-principal" },
      { appearance: "solid", tone: "role-principal", className: "bg-role-principal text-primary-foreground" },
      { appearance: "outline", tone: "role-principal", className: "border-role-principal/30 bg-role-principal-soft text-role-principal" },
      { appearance: "soft", tone: "role-accountant", className: "bg-role-accountant-soft text-role-accountant" },
      { appearance: "solid", tone: "role-accountant", className: "bg-role-accountant text-primary-foreground" },
      { appearance: "outline", tone: "role-accountant", className: "border-role-accountant/30 bg-role-accountant-soft text-role-accountant" },
      { appearance: "soft", tone: "role-teacher", className: "bg-role-teacher-soft text-role-teacher" },
      { appearance: "solid", tone: "role-teacher", className: "bg-role-teacher text-primary-foreground" },
      { appearance: "outline", tone: "role-teacher", className: "border-role-teacher/30 bg-role-teacher-soft text-role-teacher" },
      { appearance: "soft", tone: "role-staff", className: "bg-role-staff-soft text-role-staff" },
      { appearance: "solid", tone: "role-staff", className: "bg-role-staff text-primary-foreground" },
      { appearance: "outline", tone: "role-staff", className: "border-role-staff/30 bg-role-staff-soft text-role-staff" },
      { appearance: "soft", tone: "role-student", className: "bg-role-student-soft text-role-student" },
      { appearance: "solid", tone: "role-student", className: "bg-role-student text-primary-foreground" },
      { appearance: "outline", tone: "role-student", className: "border-role-student/30 bg-role-student-soft text-role-student" },
      { appearance: "soft", tone: "role-parent", className: "bg-role-parent-soft text-role-parent" },
      { appearance: "solid", tone: "role-parent", className: "bg-role-parent text-primary-foreground" },
      { appearance: "outline", tone: "role-parent", className: "border-role-parent/30 bg-role-parent-soft text-role-parent" },
      { appearance: "soft", tone: "success", className: "bg-success-soft text-success" },
      { appearance: "soft", tone: "warning", className: "bg-warning-soft text-warning" },
      { appearance: "soft", tone: "danger", className: "bg-danger-soft text-danger" },
      { appearance: "soft", tone: "info", className: "bg-info-soft text-info" },
      { appearance: "soft", tone: "neutral", className: "bg-surface-muted text-fg-muted" },
      { appearance: "soft", tone: "brand", className: "bg-primary-soft text-primary" },
      { appearance: "soft", tone: "violet", className: "bg-accent-violet-soft text-accent-violet" },
      { appearance: "soft", tone: "orange", className: "bg-accent-orange-soft text-accent-orange" },
      { appearance: "soft", tone: "ai", className: "bg-ai-light text-ai" },
      { appearance: "soft", tone: "present", className: "bg-attendance-present-soft text-attendance-present" },
      { appearance: "soft", tone: "late", className: "bg-attendance-late-soft text-attendance-late" },
      { appearance: "soft", tone: "absent", className: "bg-attendance-absent-soft text-attendance-absent" },
      { appearance: "soft", tone: "excused", className: "bg-attendance-excused-soft text-attendance-excused" },
      { appearance: "soft", tone: "holiday", className: "bg-attendance-holiday-soft text-attendance-holiday" },

      { appearance: "solid", tone: "success", className: "bg-success text-primary-foreground" },
      { appearance: "solid", tone: "warning", className: "bg-warning text-primary-foreground" },
      { appearance: "solid", tone: "danger", className: "bg-danger text-primary-foreground" },
      { appearance: "solid", tone: "info", className: "bg-info text-primary-foreground" },
      { appearance: "solid", tone: "neutral", className: "bg-border text-fg-muted" },
      { appearance: "solid", tone: "brand", className: "bg-primary-dark text-primary-foreground" },
      { appearance: "solid", tone: "violet", className: "bg-accent-violet text-primary-foreground" },
      { appearance: "solid", tone: "orange", className: "bg-accent-orange text-primary-foreground" },
      { appearance: "solid", tone: "ai", className: "bg-ai-solid text-ai-foreground" },
      { appearance: "solid", tone: "present", className: "bg-attendance-present text-primary-foreground" },
      { appearance: "solid", tone: "late", className: "bg-attendance-late text-primary-foreground" },
      { appearance: "solid", tone: "absent", className: "bg-attendance-absent text-primary-foreground" },
      { appearance: "solid", tone: "excused", className: "bg-attendance-excused text-primary-foreground" },
      { appearance: "solid", tone: "holiday", className: "bg-border text-fg-muted" },

      { appearance: "outline", tone: "success", className: "border-success/30 bg-success-soft text-success" },
      { appearance: "outline", tone: "warning", className: "border-warning/30 bg-warning-soft text-warning" },
      { appearance: "outline", tone: "danger", className: "border-danger/30 bg-danger-soft text-danger" },
      { appearance: "outline", tone: "info", className: "border-info/30 bg-info-soft text-info" },
      { appearance: "outline", tone: "neutral", className: "border-border bg-surface text-fg-muted" },
      { appearance: "outline", tone: "brand", className: "border-primary/30 bg-primary-soft text-primary" },
      { appearance: "outline", tone: "violet", className: "border-accent-violet/30 bg-accent-violet-soft text-accent-violet" },
      { appearance: "outline", tone: "orange", className: "border-accent-orange/30 bg-accent-orange-soft text-accent-orange" },
      { appearance: "outline", tone: "ai", className: "border-ai/30 bg-ai-light text-ai" },
      { appearance: "outline", tone: "present", className: "border-attendance-present/30 bg-attendance-present-soft text-attendance-present" },
      { appearance: "outline", tone: "late", className: "border-attendance-late/30 bg-attendance-late-soft text-attendance-late" },
      { appearance: "outline", tone: "absent", className: "border-attendance-absent/30 bg-attendance-absent-soft text-attendance-absent" },
      { appearance: "outline", tone: "excused", className: "border-attendance-excused/30 bg-attendance-excused-soft text-attendance-excused" },
      { appearance: "outline", tone: "holiday", className: "border-border bg-attendance-holiday-soft text-attendance-holiday" },
      { appearance: "soft", tone: "exam-draft", className: "bg-exam-draft-soft text-exam-draft" },
      { appearance: "soft", tone: "exam-in-progress", className: "bg-exam-in-progress-soft text-exam-in-progress" },
      { appearance: "soft", tone: "exam-pending-review", className: "bg-exam-pending-review-soft text-exam-pending-review" },
      { appearance: "soft", tone: "exam-approved", className: "bg-exam-approved-soft text-exam-approved" },
      { appearance: "soft", tone: "exam-redo", className: "bg-exam-redo-soft text-exam-redo" },
      { appearance: "soft", tone: "exam-published", className: "bg-exam-published-soft text-exam-published" },
      { appearance: "soft", tone: "exam-locked", className: "bg-exam-locked-soft text-exam-locked" },
      { appearance: "soft", tone: "grade-a-plus", className: "bg-grade-a-plus-soft text-grade-a-plus" },
      { appearance: "soft", tone: "grade-a", className: "bg-grade-a-soft text-grade-a" },
      { appearance: "soft", tone: "grade-b-plus", className: "bg-grade-b-plus-soft text-grade-b-plus" },
      { appearance: "soft", tone: "grade-b", className: "bg-grade-b-soft text-grade-b" },
      { appearance: "soft", tone: "grade-c-plus", className: "bg-grade-c-plus-soft text-grade-c-plus" },
      { appearance: "soft", tone: "grade-c", className: "bg-grade-c-soft text-grade-c" },
      { appearance: "soft", tone: "grade-d", className: "bg-grade-d-soft text-grade-d" },
      { appearance: "soft", tone: "grade-ng", className: "bg-grade-ng-soft text-grade-ng" },
      { appearance: "solid", tone: "exam-draft", className: "bg-exam-draft text-primary-foreground" },
      { appearance: "solid", tone: "exam-in-progress", className: "bg-exam-in-progress text-primary-foreground" },
      { appearance: "solid", tone: "exam-pending-review", className: "bg-exam-pending-review text-primary-foreground" },
      { appearance: "solid", tone: "exam-approved", className: "bg-exam-approved text-primary-foreground" },
      { appearance: "solid", tone: "exam-redo", className: "bg-exam-redo text-primary-foreground" },
      { appearance: "solid", tone: "exam-published", className: "bg-exam-published text-primary-foreground" },
      { appearance: "solid", tone: "exam-locked", className: "bg-exam-locked text-primary-foreground" },
      { appearance: "solid", tone: "grade-a-plus", className: "bg-grade-a-plus text-primary-foreground" },
      { appearance: "solid", tone: "grade-a", className: "bg-grade-a text-primary-foreground" },
      { appearance: "solid", tone: "grade-b-plus", className: "bg-grade-b-plus text-primary-foreground" },
      { appearance: "solid", tone: "grade-b", className: "bg-grade-b text-primary-foreground" },
      { appearance: "solid", tone: "grade-c-plus", className: "bg-grade-c-plus text-primary-foreground" },
      { appearance: "solid", tone: "grade-c", className: "bg-grade-c text-primary-foreground" },
      { appearance: "solid", tone: "grade-d", className: "bg-grade-d text-primary-foreground" },
      { appearance: "solid", tone: "grade-ng", className: "bg-grade-ng text-primary-foreground" },
      { appearance: "outline", tone: "exam-draft", className: "border-exam-draft/30 bg-exam-draft-soft text-exam-draft" },
      { appearance: "outline", tone: "exam-in-progress", className: "border-exam-in-progress/30 bg-exam-in-progress-soft text-exam-in-progress" },
      { appearance: "outline", tone: "exam-pending-review", className: "border-exam-pending-review/30 bg-exam-pending-review-soft text-exam-pending-review" },
      { appearance: "outline", tone: "exam-approved", className: "border-exam-approved/30 bg-exam-approved-soft text-exam-approved" },
      { appearance: "outline", tone: "exam-redo", className: "border-exam-redo/30 bg-exam-redo-soft text-exam-redo" },
      { appearance: "outline", tone: "exam-published", className: "border-exam-published/30 bg-exam-published-soft text-exam-published" },
      { appearance: "outline", tone: "exam-locked", className: "border-exam-locked/30 bg-exam-locked-soft text-exam-locked" },
      { appearance: "outline", tone: "grade-a-plus", className: "border-grade-a-plus/30 bg-grade-a-plus-soft text-grade-a-plus" },
      { appearance: "outline", tone: "grade-a", className: "border-grade-a/30 bg-grade-a-soft text-grade-a" },
      { appearance: "outline", tone: "grade-b-plus", className: "border-grade-b-plus/30 bg-grade-b-plus-soft text-grade-b-plus" },
      { appearance: "outline", tone: "grade-b", className: "border-grade-b/30 bg-grade-b-soft text-grade-b" },
      { appearance: "outline", tone: "grade-c-plus", className: "border-grade-c-plus/30 bg-grade-c-plus-soft text-grade-c-plus" },
      { appearance: "outline", tone: "grade-c", className: "border-grade-c/30 bg-grade-c-soft text-grade-c" },
      { appearance: "outline", tone: "grade-d", className: "border-grade-d/30 bg-grade-d-soft text-grade-d" },
      { appearance: "outline", tone: "grade-ng", className: "border-grade-ng/30 bg-grade-ng-soft text-grade-ng" },
      { appearance: "soft", tone: "fin-paid", className: "bg-fin-paid-soft text-fin-paid" },
      { appearance: "soft", tone: "fin-partial", className: "bg-fin-partial-soft text-fin-partial" },
      { appearance: "soft", tone: "fin-due", className: "bg-fin-due-soft text-fin-due" },
      { appearance: "soft", tone: "fin-overdue", className: "bg-fin-overdue-soft text-fin-overdue" },
      { appearance: "soft", tone: "fin-void", className: "bg-fin-void-soft text-fin-void" },
      { appearance: "soft", tone: "fin-pending", className: "bg-fin-pending-soft text-fin-pending" },
      { appearance: "solid", tone: "fin-paid", className: "bg-fin-paid text-primary-foreground" },
      { appearance: "solid", tone: "fin-partial", className: "bg-fin-partial text-primary-foreground" },
      { appearance: "solid", tone: "fin-due", className: "bg-fin-due text-primary-foreground" },
      { appearance: "solid", tone: "fin-overdue", className: "bg-fin-overdue text-primary-foreground" },
      { appearance: "solid", tone: "fin-void", className: "bg-fin-void text-primary-foreground" },
      { appearance: "solid", tone: "fin-pending", className: "bg-fin-pending text-primary-foreground" },
      { appearance: "outline", tone: "fin-paid", className: "border-fin-paid/30 bg-fin-paid-soft text-fin-paid" },
      { appearance: "outline", tone: "fin-partial", className: "border-fin-partial/30 bg-fin-partial-soft text-fin-partial" },
      { appearance: "outline", tone: "fin-due", className: "border-fin-due/30 bg-fin-due-soft text-fin-due" },
      { appearance: "outline", tone: "fin-overdue", className: "border-fin-overdue/30 bg-fin-overdue-soft text-fin-overdue" },
      { appearance: "outline", tone: "fin-void", className: "border-fin-void/30 bg-fin-void-soft text-fin-void" },
      { appearance: "outline", tone: "fin-pending", className: "border-fin-pending/30 bg-fin-pending-soft text-fin-pending" },
      { appearance: "soft", tone: "ch-app", className: "bg-ch-app-soft text-ch-app" },
      { appearance: "soft", tone: "ch-sms", className: "bg-ch-sms-soft text-ch-sms" },
      { appearance: "soft", tone: "ch-email", className: "bg-ch-email-soft text-ch-email" },
      { appearance: "soft", tone: "ch-voice", className: "bg-ch-voice-soft text-ch-voice" },
      { appearance: "soft", tone: "msg-draft", className: "bg-msg-draft-soft text-msg-draft" },
      { appearance: "soft", tone: "msg-queued", className: "bg-msg-queued-soft text-msg-queued" },
      { appearance: "soft", tone: "msg-scheduled", className: "bg-msg-scheduled-soft text-msg-scheduled" },
      { appearance: "soft", tone: "msg-sending", className: "bg-msg-sending-soft text-msg-sending" },
      { appearance: "soft", tone: "msg-sent", className: "bg-msg-sent-soft text-msg-sent" },
      { appearance: "soft", tone: "msg-delivered", className: "bg-msg-delivered-soft text-msg-delivered" },
      { appearance: "soft", tone: "msg-read", className: "bg-msg-read-soft text-msg-read" },
      { appearance: "soft", tone: "msg-acted", className: "bg-msg-acted-soft text-msg-acted" },
      { appearance: "soft", tone: "msg-failed", className: "bg-msg-failed-soft text-msg-failed" },
      { appearance: "soft", tone: "evt-academic", className: "bg-evt-academic-soft text-evt-academic" },
      { appearance: "soft", tone: "evt-exams", className: "bg-evt-exams-soft text-evt-exams" },
      { appearance: "soft", tone: "evt-sports", className: "bg-evt-sports-soft text-evt-sports" },
      { appearance: "soft", tone: "evt-cultural", className: "bg-evt-cultural-soft text-evt-cultural" },
      { appearance: "soft", tone: "evt-meeting", className: "bg-evt-meeting-soft text-evt-meeting" },
      { appearance: "soft", tone: "evt-holiday", className: "bg-evt-holiday-soft text-evt-holiday" },
      { appearance: "soft", tone: "urgent", className: "bg-urgent-soft text-urgent" },
      { appearance: "soft", tone: "emergency", className: "bg-emergency-soft text-emergency" },
      { appearance: "solid", tone: "ch-app", className: "bg-ch-app text-primary-foreground" },
      { appearance: "solid", tone: "ch-sms", className: "bg-ch-sms text-primary-foreground" },
      { appearance: "solid", tone: "ch-email", className: "bg-ch-email text-primary-foreground" },
      { appearance: "solid", tone: "ch-voice", className: "bg-ch-voice text-primary-foreground" },
      { appearance: "solid", tone: "msg-draft", className: "bg-msg-draft text-primary-foreground" },
      { appearance: "solid", tone: "msg-queued", className: "bg-msg-queued text-primary-foreground" },
      { appearance: "solid", tone: "msg-scheduled", className: "bg-msg-scheduled text-primary-foreground" },
      { appearance: "solid", tone: "msg-sending", className: "bg-msg-sending text-primary-foreground" },
      { appearance: "solid", tone: "msg-sent", className: "bg-msg-sent text-primary-foreground" },
      { appearance: "solid", tone: "msg-delivered", className: "bg-msg-delivered text-primary-foreground" },
      { appearance: "solid", tone: "msg-read", className: "bg-msg-read text-primary-foreground" },
      { appearance: "solid", tone: "msg-acted", className: "bg-msg-acted text-primary-foreground" },
      { appearance: "solid", tone: "msg-failed", className: "bg-msg-failed text-primary-foreground" },
      { appearance: "solid", tone: "evt-academic", className: "bg-evt-academic text-primary-foreground" },
      { appearance: "solid", tone: "evt-exams", className: "bg-evt-exams text-primary-foreground" },
      { appearance: "solid", tone: "evt-sports", className: "bg-evt-sports text-primary-foreground" },
      { appearance: "solid", tone: "evt-cultural", className: "bg-evt-cultural text-primary-foreground" },
      { appearance: "solid", tone: "evt-meeting", className: "bg-evt-meeting text-primary-foreground" },
      { appearance: "solid", tone: "evt-holiday", className: "bg-evt-holiday text-primary-foreground" },
      { appearance: "solid", tone: "urgent", className: "bg-urgent text-primary-foreground" },
      { appearance: "solid", tone: "emergency", className: "bg-emergency text-primary-foreground" },
      { appearance: "outline", tone: "ch-app", className: "border-ch-app/30 bg-ch-app-soft text-ch-app" },
      { appearance: "outline", tone: "ch-sms", className: "border-ch-sms/30 bg-ch-sms-soft text-ch-sms" },
      { appearance: "outline", tone: "ch-email", className: "border-ch-email/30 bg-ch-email-soft text-ch-email" },
      { appearance: "outline", tone: "ch-voice", className: "border-ch-voice/30 bg-ch-voice-soft text-ch-voice" },
      { appearance: "outline", tone: "msg-draft", className: "border-msg-draft/30 bg-msg-draft-soft text-msg-draft" },
      { appearance: "outline", tone: "msg-queued", className: "border-msg-queued/30 bg-msg-queued-soft text-msg-queued" },
      { appearance: "outline", tone: "msg-scheduled", className: "border-msg-scheduled/30 bg-msg-scheduled-soft text-msg-scheduled" },
      { appearance: "outline", tone: "msg-sending", className: "border-msg-sending/30 bg-msg-sending-soft text-msg-sending" },
      { appearance: "outline", tone: "msg-sent", className: "border-msg-sent/30 bg-msg-sent-soft text-msg-sent" },
      { appearance: "outline", tone: "msg-delivered", className: "border-msg-delivered/30 bg-msg-delivered-soft text-msg-delivered" },
      { appearance: "outline", tone: "msg-read", className: "border-msg-read/30 bg-msg-read-soft text-msg-read" },
      { appearance: "outline", tone: "msg-acted", className: "border-msg-acted/30 bg-msg-acted-soft text-msg-acted" },
      { appearance: "outline", tone: "msg-failed", className: "border-msg-failed/30 bg-msg-failed-soft text-msg-failed" },
      { appearance: "outline", tone: "evt-academic", className: "border-evt-academic/30 bg-evt-academic-soft text-evt-academic" },
      { appearance: "outline", tone: "evt-exams", className: "border-evt-exams/30 bg-evt-exams-soft text-evt-exams" },
      { appearance: "outline", tone: "evt-sports", className: "border-evt-sports/30 bg-evt-sports-soft text-evt-sports" },
      { appearance: "outline", tone: "evt-cultural", className: "border-evt-cultural/30 bg-evt-cultural-soft text-evt-cultural" },
      { appearance: "outline", tone: "evt-meeting", className: "border-evt-meeting/30 bg-evt-meeting-soft text-evt-meeting" },
      { appearance: "outline", tone: "evt-holiday", className: "border-evt-holiday/30 bg-evt-holiday-soft text-evt-holiday" },
      { appearance: "outline", tone: "urgent", className: "border-urgent/30 bg-urgent-soft text-urgent" },
      { appearance: "outline", tone: "emergency", className: "border-emergency/30 bg-emergency-soft text-emergency" },
    ],
    defaultVariants: { tone: "neutral", appearance: "soft", size: "sm" },
  },
);

export interface StatusChipProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof statusChipVariants> {
  /** Leading colored dot. */
  dot?: boolean;
}

export function StatusChip({ tone, appearance, size, dot, className, children, ...props }: StatusChipProps) {
  return (
    <span className={cn(statusChipVariants({ tone, appearance, size }), className)} {...props}>
      {dot && <span aria-hidden className="h-1.5 w-1.5 rounded-pill bg-current" />}
      {children}
    </span>
  );
}

export { statusChipVariants };

/**
 * ▲ / ▼ change indicator. Up is success, down is danger (flip with
 * `positive="down"` for metrics where lower is better). `inverse` is for
 * brand-colored cards.
 */
export function TrendChip({
  value,
  direction,
  suffix,
  positive = "up",
  inverse,
  icon = "triangle",
  className,
}: {
  value: React.ReactNode;
  direction: "up" | "down";
  suffix?: React.ReactNode;
  positive?: "up" | "down";
  inverse?: boolean;
  icon?: "triangle" | "trend";
  className?: string;
}) {
  const good = direction === positive;
  const Icon = icon === "trend" ? (direction === "up" ? TrendingUp : TrendingDown) : null;
  return (
    <span
      className={cn(
        "inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill px-3 text-body font-medium tabular",
        inverse
          ? "bg-surface/15 text-primary-foreground"
          : good
            ? "bg-success-soft text-success"
            : "bg-danger-soft text-danger",
        className,
      )}
    >
      {Icon ? (
        <Icon className="h-3.5 w-3.5" aria-hidden />
      ) : (
        <span aria-hidden className="text-[0.625em] leading-none">
          {direction === "up" ? "▲" : "▼"}
        </span>
      )}
      <span className="sr-only">{direction === "up" ? "Up" : "Down"}</span>
      {value}
      {suffix && <span className={cn("font-normal", inverse ? "text-primary-foreground/85" : "")}>{suffix}</span>}
    </span>
  );
}
