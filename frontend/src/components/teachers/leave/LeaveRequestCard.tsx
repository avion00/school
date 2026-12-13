import { useState } from "react";
import * as Collapsible from "@radix-ui/react-collapsible";
import { ArrowRight, ChevronDown, Paperclip, Sparkles } from "lucide-react";

import { AIThinking } from "@/components/ai/AiBits";
import { LeaveRequestRow } from "@/components/leave/LeaveRequestRow";
import { LEAVE_STATUS, LEAVE_TYPE, formatLeaveRange } from "@/components/teachers/meta";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { StatusChip } from "@/components/ui/StatusChip";
import { useSubstitutePlan } from "@/hooks/teachers/useTeachers";
import { cn } from "@/lib/utils";
import type { LeaveRequest } from "@/types/teacher";

/**
 * One leave request: who, type, dates, reason, remaining balance, Approve /
 * Reject. Expanding it asks the automation for an auto-substitute plan (who
 * covers each affected period) so the approver sees the impact first.
 */
export function LeaveRequestCard({
  leave,
  onApprove,
  onReject,
  onViewAttachment,
  approving,
  defaultOpen,
}: {
  leave: LeaveRequest;
  onApprove: () => void;
  onReject: () => void;
  /** Opens the attached leave application. */
  onViewAttachment: () => void;
  approving?: boolean;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(Boolean(defaultOpen));
  const pending = leave.status === "pending";
  const plan = useSubstitutePlan(leave.id, open && pending);
  const items = plan.data ?? [];
  const covered = items.filter((p) => p.substituteId).length;
  const type = LEAVE_TYPE[leave.type];

  return (
    <Collapsible.Root open={open} onOpenChange={setOpen} className={cn("rounded-tile border transition-colors duration-fast", open ? "border-border bg-surface shadow-card" : "border-transparent")}>
      <LeaveRequestRow
        name={leave.teacherName}
        photoUrl={leave.photoUrl}
        chips={<StatusChip tone={type.tone}>{type.label}</StatusChip>}
        meta={formatLeaveRange(leave.from, leave.to, leave.days)}
        reason={leave.reason}
        attachment={
          leave.attachment ? (
            <button
              type="button"
              onClick={onViewAttachment}
              aria-label={`View leave application: ${leave.attachment.name}`}
              className="inline-flex max-w-[16rem] items-center gap-1.5 rounded-pill border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-fg transition-colors duration-fast hover:border-primary/40 hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            >
              <Paperclip className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="truncate">{leave.attachment.name}</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs text-fg-muted/80">
              <Paperclip className="h-3.5 w-3.5" aria-hidden />
              No application attached
            </span>
          )
        }
        aside={
          <div className="text-right text-xs">
            <p className="text-fg-muted">Balance</p>
            <p className="font-semibold text-fg">{leave.balance} days</p>
          </div>
        }
        actions={
          pending ? (
            <div className="flex items-center gap-2">
              <Button permission="teachers.approve" size="sm" shape="pill" loading={approving} onClick={onApprove}>
                Approve
              </Button>
              <Button permission="teachers.approve" variant="outline-primary" size="sm" shape="pill" onClick={onReject}>
                Reject
              </Button>
            </div>
          ) : (
            <StatusChip tone={LEAVE_STATUS[leave.status].tone} dot>
              {LEAVE_STATUS[leave.status].label}
            </StatusChip>
          )
        }
        trailing={
          pending && (
            <Collapsible.Trigger asChild>
              <IconButton icon={ChevronDown} label={open ? "Hide substitute plan" : "Show substitute plan"} size="sm" variant="outline" className={cn("transition-transform duration-normal", open && "rotate-180")} />
            </Collapsible.Trigger>
          )
        }
      />
      <Collapsible.Content className="t-accordion-content">
        <div className="mx-3 mb-3 rounded-tile bg-ai-gradient p-3" aria-live="polite">
          {plan.isPending ? (
            <AIThinking rows={2} label="Finding free teachers…" />
          ) : plan.isError ? (
            <p className="text-sm text-danger">Couldn't build a plan. Try again.</p>
          ) : items.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-fg">
              <Sparkles className="h-4 w-4 text-ai" aria-hidden />
              No classes in this period, so no substitutes are needed.
            </p>
          ) : (
            <>
              <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-fg">
                <Sparkles className="h-4 w-4 text-ai" aria-hidden />
                Auto-substitute plan: {covered} of {items.length} periods covered
              </p>
              <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((p) => (
                  <li key={`${p.date}-${p.period.number}`} className="rounded-control bg-surface/80 px-3 py-2">
                    <p className="text-xs text-fg-muted">
                      P{p.period.number} – {p.sectionShort} {p.subjectName}
                      {leave.days > 1 && <span> · {p.date.slice(8)}</span>}
                    </p>
                    <p className="mt-1 flex items-center gap-2 text-sm text-fg">
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden />
                      {p.substituteName ? (
                        <>
                          <PersonAvatar name={p.substituteName} src={p.substitutePhotoUrl} size="xs" />
                          <span className="truncate">{p.substituteName}</span>
                        </>
                      ) : (
                        <span className="text-warning">Nobody free yet</span>
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </Collapsible.Content>
    </Collapsible.Root>
  );
}
