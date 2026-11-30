import { AnimatePresence, motion } from "framer-motion";
import { Check, CircleAlert, TriangleAlert } from "lucide-react";

import { AttendanceStatusSwitch } from "@/components/attendance/AttendanceStatusSwitch";
import { METHOD_LABEL } from "@/components/attendance/meta";
import { PersonAvatar } from "@/components/ui/avatar";
import { Skeleton, SkeletonCircle } from "@/components/ui/skeleton";
import { formatTime } from "@/lib/attendance";
import { tileColor } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { CheckInMethod, MarkStatus } from "@/types/attendance";

export type StudentCardVariant = "normal" | "review" | "absent";

/** Outline + tint per variant, drawn as a layer that cross-fades (opacity) when the variant changes. */
const LAYER: Record<StudentCardVariant, string> = {
  normal: "border-border/60 bg-surface",
  review: "border-attendance-late/60 bg-attendance-late-soft/50",
  absent: "border-attendance-absent/50 bg-attendance-absent-soft/50",
};

/**
 * One student in a register: avatar, name, roll, check-in time and method,
 * and the P / L / A / E switch. Variants: normal · review (amber outline,
 * warning icon, the reason underneath) · absent (rose outline, "Parent
 * notified ✓"). Clicking the name selects the card (e.g. for a spotlight).
 */
export function StudentAttendanceCard({
  name,
  photoUrl,
  roll,
  checkInAt,
  method,
  status,
  variant,
  note,
  parentNotifiedAt,
  selected,
  edited,
  onSelect,
  onStatusChange,
  disabled,
}: {
  name: string;
  photoUrl: string | null;
  roll: number;
  checkInAt: string | null;
  method: CheckInMethod | null;
  status: MarkStatus | null;
  variant: StudentCardVariant;
  /** Review reason ("Low-confidence face match — confirm"). */
  note?: string | null;
  parentNotifiedAt?: string | null;
  selected?: boolean;
  /** Changed but not saved yet. */
  edited?: boolean;
  onSelect?: () => void;
  onStatusChange: (status: MarkStatus) => void;
  disabled?: boolean;
}) {
  const footer =
    variant === "review" ? (
      <p className="rounded-pill bg-attendance-late-soft px-3 py-1 text-center text-xs font-medium text-attendance-late">{note ?? "Please confirm"}</p>
    ) : variant === "absent" && parentNotifiedAt ? (
      <p className="flex items-center justify-center gap-1 rounded-pill bg-attendance-absent-soft px-3 py-1 text-xs font-medium text-attendance-absent">
        Parent notified {formatTime(parentNotifiedAt)}
        <Check className="h-3 w-3" aria-hidden />
      </p>
    ) : null;

  return (
    <article
      className={cn(
        "relative isolate flex h-full flex-col gap-3 rounded-card p-4 shadow-card transition-transform duration-normal ease-out hover:-translate-y-0.5",
        selected && "ring-2 ring-primary/50",
      )}
    >
      <AnimatePresence initial={false}>
        <motion.span key={variant} aria-hidden variants={tileColor} initial="hidden" animate="show" exit="exit" className={cn("absolute inset-0 -z-10 rounded-card border", LAYER[variant])} />
      </AnimatePresence>
      {variant !== "normal" && (
        <span className={cn("absolute right-3 top-3", variant === "review" ? "text-attendance-late" : "text-attendance-absent")} title={variant === "review" ? "Needs review" : "Absent"}>
          {variant === "review" ? <TriangleAlert className="h-4 w-4" aria-label="Needs review" /> : <CircleAlert className="h-4 w-4" aria-label="Absent" />}
        </span>
      )}
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={onSelect ? Boolean(selected) : undefined}
        className="flex min-w-0 items-center gap-3 rounded-tile pr-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
      >
        <PersonAvatar name={name} src={photoUrl} size="lg" />
        <span className="min-w-0">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-sm font-semibold text-fg">{name}</span>
            {edited && <span className="h-1.5 w-1.5 shrink-0 rounded-pill bg-primary" title="Changed, not saved yet" aria-label="Changed, not saved yet" />}
          </span>
          <span className="block text-xs text-fg-muted">Roll: {roll}</span>
          <span className="block truncate text-xs text-fg-muted">{checkInAt ? `${formatTime(checkInAt)}${method ? ` · ${METHOD_LABEL[method]}` : ""}` : "— : —"}</span>
        </span>
      </button>
      <AttendanceStatusSwitch value={status} onChange={onStatusChange} name={name} disabled={disabled} />
      {footer}
    </article>
  );
}

export function StudentAttendanceCardSkeleton() {
  return (
    <div className="space-y-3 rounded-card border border-border/60 bg-surface p-4 shadow-card" aria-hidden>
      <div className="flex items-center gap-3">
        <SkeletonCircle className="h-12 w-12" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3.5 w-2/3 rounded-pill" />
          <Skeleton className="h-3 w-1/3 rounded-pill" />
        </div>
      </div>
      <Skeleton className="h-9 w-full rounded-pill" />
    </div>
  );
}
