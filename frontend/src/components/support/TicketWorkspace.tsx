/**
 * One request, worked on by the school's help desk or platform support:
 * the conversation with a reply box on the left, status, owner and the
 * requester on the right.
 */
import { useState, type ReactNode } from "react";
import { CheckCircle2, MessageSquareText, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { ActionDialog } from "@/components/academics/shared";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { useFormat } from "@/hooks/useFormat";
import { CATEGORY, dueLabel, errorText, isOpen, isOverdue, PRIORITY, shortDuration, STATUS } from "@/lib/support/meta";
import { cn } from "@/lib/utils";
import type { SupportAgent, SupportCategory, SupportPriority, SupportStatus, SupportTicket } from "@/types/support";

import { Composer, Facts, RequesterCard, Stars, Thread } from "./parts";

const QUICK: Partial<Record<SupportCategory, string[]>> = {
  fees: ["We've checked your payment and the receipt is now in the app.", "Accounts will call you today about this."],
  attendance: ["We've checked with the class teacher and corrected the record.", "Leave has been recorded for those dates."],
  exams: ["The subject teacher is looking into the marks and will update them today.", "Report cards open in the app under Results."],
  account: ["I've reset the password and sent a temporary one by SMS.", "Please sign out and sign in again."],
  technical: ["Could you send a screenshot of the error?", "IT will check this today."],
  admission: ["You're welcome to visit any weekday, 10 AM–2 PM.", "I've emailed the fee structure and admission dates."],
  transport: ["The transport office has spoken to the driver.", "The route timing has been corrected."],
  complaint: ["Thank you for telling us. The counsellor will meet your child tomorrow.", "We take this seriously and will call you today."],
};
const GENERIC = ["Thanks for letting us know — we're looking into it.", "Could you share a little more detail?"];

export interface WorkspaceActions {
  reply: (body: string, internal: boolean) => Promise<unknown>;
  status: (status: SupportStatus, resolution?: string) => Promise<unknown>;
  assign: (agentId: string | null) => Promise<unknown>;
  priority: (priority: SupportPriority) => Promise<unknown>;
}

export function TicketWorkspace({
  ticket,
  viewer,
  agents,
  actions,
  replying,
  aside,
}: {
  ticket: SupportTicket;
  viewer: "school" | "platform";
  agents: SupportAgent[];
  actions: WorkspaceActions;
  replying?: boolean;
  /** Extra side cards (send to platform, school details). */
  aside?: ReactNode;
}) {
  const f = useFormat();
  const [resolving, setResolving] = useState(false);
  const [resolution, setResolution] = useState("");
  const [busy, setBusy] = useState(false);
  const open = isOpen(ticket.status);
  const lastRequester = [...ticket.messages].reverse().find((m) => !m.system && !m.internal);
  const waitingOnUs = open && lastRequester?.author.side === "requester";

  const run = async (work: Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      await work;
      if (done) toast.success(done);
    } catch (e) {
      toast.error(errorText(e));
      throw e;
    } finally {
      setBusy(false);
    }
  };

  const messageCount = ticket.messages.filter((m) => !m.system).length;
  const firstReply = ticket.firstResponseAt ? shortDuration((new Date(ticket.firstResponseAt).getTime() - new Date(ticket.createdAt).getTime()) / 60_000) : null;

  return (
    <div className="grid items-start gap-grid xl:grid-cols-[minmax(0,1fr)_22rem]">
      <Card
        title="Conversation"
        subtitle={`${messageCount} ${messageCount === 1 ? "message" : "messages"} · started ${f.relative(ticket.createdAt)}`}
        actions={
          open ? (
            <Button size="sm" shape="pill" onClick={() => setResolving(true)} disabled={busy}>
              <CheckCircle2 aria-hidden />
              Mark resolved
            </Button>
          ) : (
            <Button size="sm" variant="outline" shape="pill" onClick={() => void run(actions.status("in-progress"), "Reopened.").catch(() => undefined)} disabled={busy}>
              <RotateCcw aria-hidden />
              Reopen
            </Button>
          )
        }
      >
        <div className="-mx-1 max-h-[min(36rem,62vh)] overflow-y-auto px-1 pb-2 pt-1 scrollbar-auto">
          <Thread ticket={ticket} viewer={viewer} />
        </div>
        {ticket.resolution && !open && (
          <div className="mt-4 flex items-start gap-3 rounded-card bg-success-soft px-4 py-3">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
            <div className="text-body">
              <p className="font-semibold text-fg">Resolved</p>
              <p className="text-fg-muted">{ticket.resolution}</p>
            </div>
          </div>
        )}
        {ticket.rating != null && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-card border border-border px-4 py-3">
            <Stars value={ticket.rating} size="sm" />
            <span className="text-body text-fg-muted">{ticket.feedback ? `“${ticket.feedback}”` : `${ticket.requester.name.split(" ")[0]} rated this ${ticket.rating} out of 5.`}</span>
          </div>
        )}
        <div className="mt-4">
          <Composer
            staff
            busy={replying || busy}
            quickReplies={open ? (QUICK[ticket.category] ?? GENERIC) : []}
            placeholder={open ? `Reply to ${ticket.requester.name.split(" ")[0]}…` : "Replying reopens this request…"}
            onSend={(body, internal) => run(actions.reply(body, internal), internal ? "Note added." : "Reply sent.")}
          />
        </div>
      </Card>

      <div className="space-y-grid">
        <Card title="Request">
          <div className="space-y-4">
            <FormField label="Status">
              <PremiumSelect
                value={ticket.status}
                onChange={(v) => (v === "resolved" || v === "closed" ? setResolving(true) : void run(actions.status(v as SupportStatus), "Status updated.").catch(() => undefined))}
                options={(Object.keys(STATUS) as SupportStatus[]).map((s) => ({ value: s, label: STATUS[s].label }))}
              />
            </FormField>
            <FormField label={viewer === "platform" ? "Support agent" : "Assigned to"}>
              <PremiumSelect
                value={ticket.assignee?.id ?? ""}
                onChange={(v) => void run(actions.assign(v || null), v ? "Assigned." : "Unassigned.").catch(() => undefined)}
                options={[{ value: "", label: "Unassigned" }, ...agents.map((a) => ({ value: a.id, label: `${a.name} · ${a.team}` }))]}
              />
            </FormField>
            <FormField label="Priority">
              <SegmentedControl
                ariaLabel="Priority"
                semantics="radio"
                size="xs"
                stretch
                value={ticket.priority}
                onChange={(p) => void run(actions.priority(p), "Priority updated.").catch(() => undefined)}
                options={(["low", "normal", "high", "urgent"] as SupportPriority[]).map((p) => ({ value: p, label: PRIORITY[p].label, tone: p === "urgent" ? "danger" : p === "high" ? "orange" : undefined }))}
              />
            </FormField>
          </div>
          <div className="mt-5 border-t border-border/70 pt-4">
            <Facts
              rows={[
                ["Type", CATEGORY[ticket.category].label],
                ["Opened", f.dateTime(ticket.createdAt)],
                firstReply
                  ? ["First reply", `after ${firstReply}`]
                  : ["First reply due", <span key="due" className={cn(isOverdue(ticket) ? "text-danger" : "text-fg")}>{dueLabel(ticket.dueAt)}</span>],
                open
                  ? ["Last message", <StatusChip key="w" tone={waitingOnUs ? "warning" : "neutral"}>{waitingOnUs ? "From the requester" : "From you"}</StatusChip>]
                  : ["Resolved", ticket.resolvedAt ? f.dateTime(ticket.resolvedAt) : "—"],
              ]}
            />
          </div>
        </Card>

        <Card title="Requester">
          <RequesterCard person={ticket.requester} channel={ticket.channel} about={ticket.about} />
        </Card>

        {aside}
      </div>

      <ActionDialog
        open={resolving}
        onClose={() => setResolving(false)}
        icon={MessageSquareText}
        title="Mark as resolved"
        description={`${ticket.requester.name.split(" ")[0]} is told it's resolved and asked to rate the help. They can reopen it if it isn't fixed.`}
        confirm="Mark resolved"
        busy={busy}
        onConfirm={() =>
          void run(actions.status("resolved", resolution), "Marked as resolved.")
            .then(() => {
              setResolving(false);
              setResolution("");
            })
            .catch(() => undefined)
        }
      >
        <FormField label="What fixed it?" hint="Shown to the requester. Optional.">
          <Textarea value={resolution} onChange={(e) => setResolution(e.target.value)} rows={3} placeholder="e.g. Payment matched and receipt issued." />
        </FormField>
      </ActionDialog>
    </div>
  );
}
