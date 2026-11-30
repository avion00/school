import { AnimatePresence, motion } from "framer-motion";
import { Check, Lock, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";

import { withTwoStep } from "@/components/access/twoStep";
import { Money } from "@/components/finance/FinanceBits";
import { requestedBy } from "@/components/finance/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ListSkeleton } from "@/components/ui/ListItem";
import { StatusChip } from "@/components/ui/StatusChip";
import { useApprovals, useDecideApproval } from "@/hooks/finance/useFinance";
import { collapseOut } from "@/lib/motion";
import type { ApprovalView } from "@/services/financeService";
import type { ApprovalKind } from "@/types/finance";

/** Approve / Reject for one request. When the signed-in role may not decide, it says why. */
export function ApprovalButtons({ view, size = "xs" }: { view: ApprovalView; size?: "xs" | "sm" }) {
  const decide = useDecideApproval();
  const { request, decision } = view;
  const run = (approve: boolean) =>
    decide.mutate(
      { id: request.id, approve },
      { onSuccess: () => toast.success(`${request.title} ${approve ? "approved" : "rejected"}.`) },
    );
  if (!decision.ok) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-fg-muted">
        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {decision.reason}
      </p>
    );
  }
  const busy = decide.isPending;
  return (
    <div className="flex gap-2">
      <Button permission="fees.approve" size={size} shape="pill" onClick={() => withTwoStep("fees.approve", () => run(true))} loading={busy && decide.variables?.approve} disabled={busy} aria-label={`Approve ${request.title}`}>
        <Check aria-hidden />
        Approve
      </Button>
      <Button permission="fees.approve" size={size} shape="pill" variant="outline" className="text-danger" onClick={() => run(false)} loading={busy && !decide.variables?.approve} disabled={busy} aria-label={`Reject ${request.title}`}>
        <X aria-hidden />
        Reject
      </Button>
    </div>
  );
}

/**
 * Requests waiting for a second person. A decided one leaves the list. Renders
 * nothing when nothing is waiting, unless `showEmpty`.
 */
export function ApprovalList({ kinds, title = "Waiting for approval", showEmpty, id }: { kinds: ApprovalKind[]; title?: string; showEmpty?: boolean; id?: string }) {
  const query = useApprovals(kinds);
  if (!showEmpty && query.data && query.data.length === 0) return null;
  return (
    <Card id={id} title={title} icon={ShieldCheck} actions={query.data?.length ? <StatusChip tone="fin-pending">{query.data.length} pending</StatusChip> : undefined}>
      <AsyncContent query={query} compact skeleton={<ListSkeleton rows={2} />} empty={{ title: "Nothing is waiting", icon: ShieldCheck }}>
        {(list) => (
          <ul aria-live="polite">
            <AnimatePresence initial={false}>
              {list.map((view) => (
                <motion.li key={view.request.id} layout variants={collapseOut} initial={false} animate="show" exit="exit" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border py-3 first:pt-0 last:border-b-0 last:pb-0">
                  <div className="min-w-[14rem] flex-1">
                    <p className="text-sm font-medium text-fg">
                      {view.request.title} <span className="font-normal text-fg-muted">· {view.request.detail}</span>
                    </p>
                    <p className="text-xs text-fg-muted">
                      {view.request.reason} · {requestedBy(view.request)}
                    </p>
                  </div>
                  <Money amount={view.request.amount} className="text-sm font-semibold text-fg" />
                  <ApprovalButtons view={view} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
}
