import type { ReactNode } from "react";

import { PersonAvatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

/**
 * The visible part of a leave request (teachers and students): who, type
 * chips, dates, reason, and the decision buttons.
 *  - row: one line (Teacher › Leave); `aside` (balance) and `trailing` (expand) sit at the end,
 *    `attachment` beside the reason.
 *  - columns: person · reason + attachment · stacked actions, with an optional
 *    full-width `note` underneath (Attendance › Leave Requests, AI auto-check).
 */
export function LeaveRequestRow({
  layout = "row",
  name,
  photoUrl,
  chips,
  meta,
  subline,
  reason,
  attachment,
  note,
  aside,
  actions,
  trailing,
  className,
}: {
  layout?: "row" | "columns";
  name: string;
  photoUrl: string | null;
  /** Next to the name (type, class). */
  chips?: ReactNode;
  /** Row layout: after the chips ("24–26 Nov · 3 days"). */
  meta?: ReactNode;
  /** Columns layout: lines under the name (submitted by, dates). */
  subline?: ReactNode;
  reason?: ReactNode;
  attachment?: ReactNode;
  note?: ReactNode;
  aside?: ReactNode;
  actions?: ReactNode;
  trailing?: ReactNode;
  className?: string;
}) {
  if (layout === "columns") {
    return (
      <div className={cn("p-4", className)}>
        <div className="grid items-center gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto]">
          <div className="flex min-w-0 items-center gap-3">
            <PersonAvatar name={name} src={photoUrl} size="xl" />
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2">
                <span className="truncate font-semibold text-fg">{name}</span>
                {chips}
              </p>
              {subline && <div className="mt-1 space-y-0.5 text-xs text-fg-muted">{subline}</div>}
            </div>
          </div>
          <div className="min-w-0 space-y-2 border-border md:border-l md:pl-4">
            {reason && <p className="text-sm text-fg">{reason}</p>}
            {attachment}
          </div>
          {actions && <div className="flex gap-2 border-border md:flex-col md:border-l md:pl-4">{actions}</div>}
        </div>
        {note && <div className="mt-3">{note}</div>}
      </div>
    );
  }
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 p-3", className)}>
      <PersonAvatar name={name} src={photoUrl} size="lg" />
      <div className="min-w-[10rem] flex-1">
        <p className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-fg">{name}</span>
          {chips}
          {meta && <span className="text-sm text-fg-muted">{meta}</span>}
        </p>
        {(reason || attachment) && (
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            {reason && <p className="min-w-0 truncate text-xs text-fg-muted">{reason}</p>}
            {attachment}
          </div>
        )}
      </div>
      {aside}
      {actions}
      {trailing}
    </div>
  );
}
