/** One help request at the school: the conversation, status, owner and requester. */
import { useState } from "react";
import { ArrowUpRight, LifeBuoy, ShieldCheck } from "lucide-react";
import { Navigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { useCurrentUser } from "@/components/access/useAccess";
import { ActionDialog } from "@/components/academics/shared";
import { PageHeader } from "@/components/layout/PageHeader";
import { Composer, Facts, PriorityPill, StatusPill, Thread } from "@/components/support/parts";
import { TicketWorkspace } from "@/components/support/TicketWorkspace";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { FormField } from "@/components/ui/form-field";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { useSupportActions, useSupportAgents, useSupportTicket } from "@/hooks/support/useSupport";
import { useFormat } from "@/hooks/useFormat";
import { CATEGORY, errorText, isOpen } from "@/lib/support/meta";
import type { SupportTicket } from "@/types/support";

function EscalateCard({ ticket }: { ticket: SupportTicket }) {
  const { escalate } = useSupportActions();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  if (ticket.desk === "platform")
    return (
      <Card className="p-card">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ai-light text-ai">
            <ShieldCheck className="h-[1.125rem] w-[1.125rem]" aria-hidden />
          </span>
          <div>
            <p className="text-body font-semibold text-fg">Platform support has this</p>
            <p className="mt-0.5 text-body text-fg-muted">{ticket.assignee ? `${ticket.assignee.name} is working on it.` : "Waiting for an agent to pick it up."} You can still reply and add notes.</p>
          </div>
        </div>
      </Card>
    );
  if (!isOpen(ticket.status)) return null;
  return (
    <Card className="p-card">
      <p className="text-body font-semibold text-fg">Can't fix it here?</p>
      <p className="mt-1 text-body text-fg-muted">Send it to platform support — for bugs, missing features or anything in the software itself.</p>
      <Button className="mt-3" size="sm" variant="outline" shape="pill" onClick={() => setOpen(true)}>
        <LifeBuoy aria-hidden />
        Send to platform support
      </Button>
      <ActionDialog
        open={open}
        onClose={() => setOpen(false)}
        icon={LifeBuoy}
        title="Send to platform support"
        description="The platform team can see this conversation and reply to the requester. You'll keep seeing every message."
        confirm="Send to platform"
        busy={escalate.isPending}
        disabled={note.trim().length < 6}
        onConfirm={() =>
          escalate.mutate(
            { id: ticket.id, note },
            {
              onSuccess: () => {
                toast.success("Sent to platform support.");
                setOpen(false);
                setNote("");
              },
              onError: (e) => toast.error(errorText(e)),
            },
          )
        }
      >
        <FormField label="What have you tried?" required>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} placeholder="e.g. The teacher has the right role, we reset the session, still blocked." />
        </FormField>
      </ActionDialog>
    </Card>
  );
}

/** The school's own request to platform support: the school is the one asking. */
function OwnPlatformRequest({ ticket }: { ticket: SupportTicket }) {
  const f = useFormat();
  const { reply } = useSupportActions();
  return (
    <div className="grid items-start gap-grid xl:grid-cols-[minmax(0,1fr)_22rem]">
      <Card title="Conversation with platform support" subtitle={`Started ${f.relative(ticket.createdAt)}`}>
        <div className="-mx-1 max-h-[min(36rem,62vh)] overflow-y-auto px-1 pb-2 pt-1 scrollbar-auto">
          <Thread ticket={ticket} viewer="requester" />
        </div>
        <div className="mt-4">
          <Composer
            busy={reply.isPending}
            placeholder="Reply to platform support…"
            onSend={(body) =>
              reply.mutateAsync({ id: ticket.id, body }).then(
                () => toast.success("Reply sent."),
                (e) => {
                  toast.error(errorText(e));
                  throw e;
                },
              )
            }
          />
        </div>
      </Card>
      <Card title="Request">
        <Facts
          rows={[
            ["Status", <StatusPill key="s" status={ticket.status} requester />],
            ["Priority", <PriorityPill key="p" priority={ticket.priority} />],
            ["Type", CATEGORY[ticket.category].label],
            ["Agent", ticket.assignee?.name ?? "Not picked up yet"],
            ["Opened", f.dateTime(ticket.createdAt)],
          ]}
        />
      </Card>
    </div>
  );
}

export function HelpTicketPage() {
  const { id = "" } = useParams();
  const desk = useCurrentUser().roles.some((r) => r.roleId === "school-admin" || r.roleId === "principal");
  return desk ? <DeskTicket id={id} /> : <Navigate to={`/help?request=${encodeURIComponent(id)}`} replace />;
}

function DeskTicket({ id }: { id: string }) {
  const query = useSupportTicket(id);
  const agents = useSupportAgents();
  const { reply, setStatus, assign, setPriority } = useSupportActions();
  const t = query.data;
  const own = t && t.desk === "platform" && !t.escalated;

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Help Desk", to: "/help" }, { label: t?.number ?? "Request" }]}
        title={t?.subject ?? (query.isLoading ? "Loading…" : "Request")}
        description={
          t ? (
            <span className="flex flex-wrap items-center gap-2">
              <span className="tabular-nums">{t.number}</span>
              <StatusPill status={t.status} />
              <PriorityPill priority={t.priority} quiet />
              {t.desk === "platform" && <StatusChip tone="ai">{t.escalated ? "Sent to platform" : "Platform support"}</StatusChip>}
            </span>
          ) : undefined
        }
        actions={
          t?.requester.role === "student" || t?.requester.role === "parent" ? (
            <Button size="lg" variant="outline" shape="pill" asChild>
              <a href={t.requester.role === "student" ? "/students" : "/parents/list"}>
                Open records
                <ArrowUpRight aria-hidden />
              </a>
            </Button>
          ) : undefined
        }
      />
      {query.isLoading ? (
        <div className="grid gap-grid xl:grid-cols-[minmax(0,1fr)_22rem]">
          <Skeleton className="h-[32rem] w-full rounded-card" />
          <Skeleton className="h-80 w-full rounded-card" />
        </div>
      ) : query.isError ? (
        <Card>
          <ErrorState title="Couldn't open this request" description={errorText(query.error)} onRetry={() => void query.refetch()} />
        </Card>
      ) : !t ? (
        <Card>
          <EmptyState icon={LifeBuoy} title="Request not found" description="It may have been removed." />
        </Card>
      ) : own ? (
        <OwnPlatformRequest ticket={t} />
      ) : (
        <TicketWorkspace
          ticket={t}
          viewer="school"
          agents={agents.data ?? []}
          replying={reply.isPending}
          actions={{
            reply: (body, internal) => reply.mutateAsync({ id: t.id, body, internal }),
            status: (status, resolution) => setStatus.mutateAsync({ id: t.id, status, resolution }),
            assign: (agentId) => assign.mutateAsync({ id: t.id, agentId }),
            priority: (priority) => setPriority.mutateAsync({ id: t.id, priority }),
          }}
          aside={<EscalateCard ticket={t} />}
        />
      )}
    </div>
  );
}
