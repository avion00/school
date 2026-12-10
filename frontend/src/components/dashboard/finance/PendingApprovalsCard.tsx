import { CheckCircle2, ClipboardCheck } from "lucide-react";

import { APPROVAL_KIND } from "@/components/dashboard/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/IconTile";
import { ListItem, ListSkeleton } from "@/components/ui/ListItem";
import { useDecideApproval, usePendingApprovals } from "@/hooks/dashboard/useDashboard";
import { timeAgo } from "@/lib/format";

/** Requests waiting for the principal: approve or reject inline. */
export function PendingApprovalsCard() {
  const query = usePendingApprovals();
  const decide = useDecideApproval();
  return (
    <Card title="Pending Approvals" icon={CheckCircle2} iconStyle="tile" className="h-full">
      <AsyncContent
        query={query}
        compact
        skeleton={<ListSkeleton rows={3} />}
        empty={{ title: "All caught up", description: "Nothing is waiting for your approval.", icon: ClipboardCheck }}
      >
        {(rows) => (
          <div>
            {rows.map((a) => {
              const kind = APPROVAL_KIND[a.kind];
              const busy = decide.isPending && decide.variables?.approval.id === a.id;
              return (
                <ListItem
                  key={a.id}
                  divided
                  leading={
                    <span className="relative shrink-0">
                      <PersonAvatar name={a.personName} size="md" />
                      <IconTile icon={kind.icon} tone={kind.tone} size="sm" round className="absolute -bottom-1 -right-1 h-5 w-5 ring-2 ring-surface [&_svg]:size-3" />
                    </span>
                  }
                  title={a.title}
                  subtitle={`${a.subject} · ${timeAgo(a.requestedAt, { short: true })}`}
                  trailing={
                    <>
                      <Button permission="fees.approve"
                        variant="outline-primary"
                        size="xs"
                        shape="pill"
                        disabled={busy}
                        aria-label={`Approve ${a.title} for ${a.subject}`}
                        onClick={() => decide.mutate({ approval: a, decision: "approve" })}
                      >
                        Approve
                      </Button>
                      <Button permission="fees.approve"
                        variant="outline"
                        size="xs"
                        shape="pill"
                        disabled={busy}
                        aria-label={`Reject ${a.title} for ${a.subject}`}
                        onClick={() => decide.mutate({ approval: a, decision: "reject" })}
                      >
                        Reject
                      </Button>
                    </>
                  }
                />
              );
            })}
          </div>
        )}
      </AsyncContent>
    </Card>
  );
}
