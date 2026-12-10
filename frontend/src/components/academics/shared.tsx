/** Small pieces every Academics page uses: year choice, capacity bars, section chips, dialog frame. */
import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { ChevronDown, Loader2, Lock, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";

import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Dropdown } from "@/components/ui/Dropdown";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { useFormat } from "@/hooks/useFormat";
import type { AcademicYearState } from "@/components/academics/state";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { subjectDot } from "@/lib/timetable/subjectColors";
import { cn } from "@/lib/utils";
import type { SectionView } from "@/services/academicsFacts";

export function YearSelect({ year }: { year: AcademicYearState }) {
  if (year.years.length < 2) return null;
  return <PremiumSelect value={year.selected} onChange={year.setYear} options={year.years.map((y) => ({ value: y.id, label: y.name }))} aria-label="Academic year" size="pill" />;
}

export function ReadOnlyNotice({ year }: { year: AcademicYearState }) {
  if (!year.readOnly) return null;
  return (
    <Callout tone="info" icon={Lock} title={`${year.name} is read-only`}>
      Past years can't be changed. Student numbers are kept for the current year only.
    </Callout>
  );
}

export function SubjectDot({ colorIndex, className }: { colorIndex: number; className?: string }) {
  return <span aria-hidden className={cn("inline-block h-2.5 w-2.5 shrink-0 rounded-pill", subjectDot(colorIndex), className)} />;
}

/** Seats used. The words say it too, so colour is never the only signal. */
export function CapacityBar({ students, capacity, size = "sm", showText, className }: { students: number; capacity: number; size?: "xs" | "sm"; showText?: boolean; className?: string }) {
  const format = useFormat();
  const ratio = capacity > 0 ? students / capacity : 0;
  const tone = ratio > 1 ? "bg-danger" : ratio > 0.95 ? "bg-warning" : "bg-primary";
  const text = `${format.number(students)} of ${format.number(capacity)} seats${ratio > 1 ? ", over capacity" : ""}`;
  return (
    <span className={cn("block min-w-0", className)}>
      <span role="meter" aria-label={text} aria-valuemin={0} aria-valuemax={capacity} aria-valuenow={Math.min(students, capacity)} className={cn("block w-full overflow-hidden rounded-pill bg-surface-muted", size === "xs" ? "h-1" : "h-2")}>
        <motion.span className={cn("block h-full w-full origin-left rounded-pill", tone)} initial={{ scaleX: 0 }} animate={{ scaleX: Math.min(1, ratio) }} transition={{ duration: DURATION.slow, ease: EASE_OUT }} />
      </span>
      {showText && <span className="mt-1 block text-xs tabular text-fg-muted">{text}</span>}
    </span>
  );
}

/** "A · 42/45" with a mini bar; opens the section. */
export function SectionChip({ section }: { section: SectionView }) {
  const format = useFormat();
  return (
    <Link
      to={`/academics/classes/${section.classId}/sections/${section.id}`}
      aria-label={`${section.title}: ${section.students} of ${section.capacity} students`}
      className="block min-w-[4.75rem] rounded-control border border-border bg-surface px-2.5 py-1.5 transition-colors duration-fast hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold text-fg">{section.name}</span>
        <span className="text-xs tabular text-fg-muted">
          {format.number(section.students)}/{format.number(section.capacity)}
        </span>
      </span>
      <CapacityBar students={section.students} capacity={section.capacity} size="xs" className="mt-1" />
    </Link>
  );
}

export function TeacherName({ teacher, missing = "Not assigned", link = false }: { teacher: { id?: string; name: string; photoUrl: string | null } | null | undefined; missing?: string; /** Links the name to the teacher's profile. */ link?: boolean }) {
  if (!teacher) return <span className="text-warning">{missing}</span>;
  const body = (
    <>
      <PersonAvatar name={teacher.name} src={teacher.photoUrl} size="xs" />
      <span className="truncate">{teacher.name}</span>
    </>
  );
  return link && teacher.id ? (
    <Link to={`/teachers/${teacher.id}`} onClick={(e) => e.stopPropagation()} className="inline-flex min-w-0 items-center gap-2 rounded-control transition-colors duration-fast hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
      {body}
    </Link>
  ) : (
    <span className="inline-flex min-w-0 items-center gap-2">{body}</span>
  );
}

const TONE_TILE = { brand: "bg-primary-soft text-primary", danger: "bg-danger-soft text-danger", warning: "bg-warning-soft text-warning" } as const;

/**
 * The academics dialog: icon and title, a body that scrolls on its own, and a
 * footer bar with Cancel / confirm. Opens with a soft rise and fade.
 */
export function ActionDialog({
  open,
  onClose,
  title,
  description,
  confirm,
  onConfirm,
  disabled,
  busy,
  danger,
  wide,
  icon: Icon,
  tone,
  aside,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  confirm: string;
  onConfirm: () => void;
  disabled?: boolean;
  busy?: boolean;
  danger?: boolean;
  wide?: boolean;
  icon?: LucideIcon;
  tone?: keyof typeof TONE_TILE;
  /** Left of the buttons in the footer (a short summary). */
  aside?: ReactNode;
  children?: ReactNode;
}) {
  const t = tone ?? (danger ? "danger" : "brand");
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        className={cn(
          "flex max-h-[88vh] flex-col gap-0 overflow-hidden rounded-card border-border/60 bg-surface p-0 shadow-pop",
          "data-[state=open]:slide-in-from-bottom-3 data-[state=closed]:slide-out-to-bottom-2 data-[state=open]:duration-300 data-[state=closed]:duration-200 data-[state=open]:ease-out",
          wide ? "max-w-2xl" : "max-w-lg",
        )}
      >
        <DialogHeader className="flex-row items-start gap-4 space-y-0 px-6 pb-4 pt-6 text-left">
          {Icon && (
            <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-pill", TONE_TILE[t])}>
              <Icon className="h-5 w-5" aria-hidden />
            </span>
          )}
          <div className="min-w-0 flex-1 space-y-1 pr-6">
            <DialogTitle className="text-title font-semibold leading-tight tracking-tight text-fg">{title}</DialogTitle>
            {description ? <DialogDescription className="text-body text-fg-muted">{description}</DialogDescription> : <DialogDescription className="sr-only">{title}</DialogDescription>}
          </div>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-6">{children}</div>
        <DialogFooter className="flex-row items-center gap-2 border-t border-border/60 bg-surface-muted/50 px-6 py-4 sm:space-x-0">
          <div className="min-w-0 flex-1 text-sm text-fg-muted">{aside}</div>
          <Button variant="outline" shape="pill" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={danger ? "destructive" : "default"} shape="pill" disabled={disabled || busy} onClick={onConfirm}>
            {busy && <Loader2 className="animate-spin" aria-hidden />}
            {busy ? "Working…" : confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Preview rows that arrive one after another. */
export function PreviewList({ items, empty, max = 8, title }: { items: { id: string; content: ReactNode }[]; empty: string; max?: number; title?: ReactNode }) {
  if (!items.length) return <p className="rounded-tile border border-dashed border-border px-4 py-6 text-center text-sm text-fg-muted">{empty}</p>;
  return (
    <div className="overflow-hidden rounded-tile border border-border/70 bg-surface">
      {title && <p className="border-b border-border/60 bg-surface-muted/60 px-4 py-2 text-xs font-medium uppercase tracking-wide text-fg-muted">{title}</p>}
      <ul className="max-h-72 divide-y divide-border/60 overflow-y-auto">
        {items.map((item, i) => (
          <motion.li key={item.id} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DURATION.fast, ease: EASE_OUT, delay: Math.min(i, max) * 0.025 }} className="px-4 py-2.5 text-sm transition-colors duration-fast hover:bg-surface-muted/60">
            {item.content}
          </motion.li>
        ))}
      </ul>
    </div>
  );
}

/** A table cell that is also its own menu (inline editing of a choice). */
export function CellPick({ label, value, text, options, onPick, disabled }: { label: string; value: string; text: ReactNode; options: { value: string; label: string }[]; onPick: (v: string) => void; disabled?: boolean }) {
  if (disabled) return <>{text}</>;
  return (
    <Dropdown
      value={value}
      items={options}
      onSelect={onPick}
      align="start"
      className="max-h-64 overflow-y-auto"
      trigger={
        <button type="button" aria-label={label} className="inline-flex max-w-full items-center gap-1.5 rounded-control px-1.5 py-1 text-left hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50">
          <span className="truncate">{text}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden />
        </button>
      }
    />
  );
}
