/**
 * Platform support: requests every school sends to the platform team (from
 * their admins, or problems their help desk couldn't fix), and a read on every
 * school's help desk so the team can step in anywhere.
 */
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Building2, Hand, Inbox, ListFilter, Undo2 } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { ActionDialog } from "@/components/academics/shared";
import { PageHeader } from "@/components/layout/PageHeader";
import { TicketRow } from "@/components/support/parts";
import { ScrollRow } from "@/components/support/ScrollRow";
import { TicketWorkspace } from "@/components/support/TicketWorkspace";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { SearchField } from "@/components/ui/FilterBar";
import { FormField } from "@/components/ui/form-field";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { usePlatformAgents, usePlatformSchoolLoad, usePlatformSupportActions, usePlatformSupportStats, usePlatformTicket, usePlatformTickets } from "@/hooks/support/useSupport";
import { useUrlState } from "@/hooks/useUrlState";
import { DURATION } from "@/lib/motion";
import { errorText, isOpen, shortDuration } from "@/lib/support/meta";
import { cn } from "@/lib/utils";
import type { SupportTicket, SupportTicketRow } from "@/types/support";

type Tab = "platform" | "escalated" | "admins" | "all";

const TABS: { value: Tab; label: string }[] = [
  { value: "platform", label: "For us" },
  { value: "escalated", label: "Sent by help desks" },
  { value: "admins", label: "From school admins" },
  { value: "all", label: "Every school's desk" },
];

function inTab(r: SupportTicketRow, tab: Tab) {
  if (tab === "platform") return r.desk === "platform";
  if (tab === "escalated") return r.desk === "platform" && r.escalated;
  if (tab === "admins") return r.desk === "platform" && !r.escalated;
  return true;
}

const path = (r: { schoolId: string; id: string }) => `/platform/support/${r.schoolId}/${r.id}`;

export function PlatformSupportPage() {
  const navigate = useNavigate();
  const [{ tab, show, school, q }, update] = useUrlState({ tab: "platform", show: "open", school: "", q: "" });
  const list = usePlatformTickets();
  const stats = usePlatformSupportStats();
  const load = usePlatformSchoolLoad();

  const rows = useMemo(() => list.data ?? [], [list.data]);
  const scoped = useMemo(() => rows.filter((r) => (!school || r.schoolId === school) && (show === "all" || (show === "open" ? isOpen(r.status) : !isOpen(r.status)))), [rows, school, show]);
  const counts = Object.fromEntries(TABS.map((t) => [t.value, scoped.filter((r) => inTab(r, t.value)).length])) as Record<Tab, number>;
  const needle = q.trim().toLowerCase();
  const shown = scoped.filter((r) => inTab(r, tab as Tab) && (!needle || [r.subject, r.requester.name, r.number, r.schoolName].some((x) => x.toLowerCase().includes(needle))));
  const s = stats.data;

  return (
    <div className="space-y-6">
      <PageHeader size="display" title="Support" description="Requests from every school — the ones sent to you, and every help desk you can step into." />

      {stats.isLoading || !s ? (
        <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>
      ) : (
        <Stagger className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
          <StaggerItem>
            <KpiCard highlighted label="Waiting for Platform" value={s.open} footer={<span className="text-body text-primary-foreground/80">{s.unassigned ? `${s.unassigned} not picked up` : "All picked up"}</span>} />
          </StaggerItem>
          <StaggerItem>
            <KpiCard label="Overdue" value={s.overdue} tone={s.overdue ? "danger" : "default"} footer={<StatusChip tone={s.overdue ? "danger" : "success"}>{s.overdue ? "Past the reply time" : "All on time"}</StatusChip>} />
          </StaggerItem>
          <StaggerItem>
            <KpiCard label="First Reply" value={s.avgFirstResponse == null ? "—" : shortDuration(s.avgFirstResponse)} footer={<span className="text-body text-fg-muted">Average over the last 30 days</span>} />
          </StaggerItem>
          <StaggerItem>
            <KpiCard label="School Satisfaction" value={s.satisfaction == null ? "—" : `${s.satisfaction.toFixed(1)}/5`} footer={<span className="text-body text-fg-muted">{s.ratings} ratings · {s.resolvedThisWeek} resolved this week</span>} />
          </StaggerItem>
        </Stagger>
      )}

      <div className="grid items-start gap-grid xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="overflow-hidden">
          <div className="space-y-4 border-b border-border/70 p-card">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-fg">Requests</h2>
                <p className="text-body text-fg-muted">Urgent and overdue first</p>
              </div>
              <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:flex-none">
                <PremiumSelect
                  size="pill"
                  icon={ListFilter}
                  value={show}
                  onChange={(v) => update({ show: v })}
                  options={[
                    { value: "open", label: "Open" },
                    { value: "done", label: "Resolved" },
                    { value: "all", label: "All requests" },
                  ]}
                  className="w-40 shrink-0"
                />
                <SearchField value={q} onChange={(v) => update({ q: v })} placeholder="Search requests…" className="min-w-0 flex-1 sm:w-60 sm:flex-none" />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 lg:flex-nowrap">
              <ScrollRow className="min-w-0 flex-1">
                <SegmentedControl variant="pills" size="sm" countStyle="badge" ariaLabel="Which requests" value={tab as Tab} onChange={(v) => update({ tab: v })} options={TABS.map((t) => ({ ...t, count: counts[t.value] }))} className="w-max flex-nowrap" />
              </ScrollRow>
              <PremiumSelect
                size="pill"
                value={school}
                onChange={(v) => update({ school: v })}
                icon={Building2}
                options={[{ value: "", label: "All schools" }, ...(load.data ?? []).map((x) => ({ value: x.schoolId, label: x.name }))]}
                className="w-full shrink-0 sm:w-56"
              />
            </div>
          </div>
          {list.isLoading ? (
            <div className="space-y-3 p-card">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-20 w-full rounded-card" />)}</div>
          ) : list.isError ? (
            <ErrorState title="Couldn't load requests" description={errorText(list.error)} onRetry={() => void list.refetch()} />
          ) : shown.length === 0 ? (
            <EmptyState icon={Inbox} title={needle ? "No requests match" : "Nothing waiting"} description={needle ? "Try a school name, title or number." : "Requests schools send to platform support show up here."} />
          ) : (
            <AnimatePresence initial={false}>
              <motion.ul key={`${tab}-${show}-${school}`} className="divide-y divide-border/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: DURATION.fast }}>
                {shown.map((r) => (
                  <li key={`${r.schoolId}-${r.id}`}>
                    <TicketRow row={r} showSchool onOpen={() => navigate(path(r))} />
                  </li>
                ))}
              </motion.ul>
            </AnimatePresence>
          )}
        </Card>

        <Card title="Schools" subtitle="Open requests per school">
          {load.isLoading ? (
            <Skeleton className="h-48 w-full rounded-card" />
          ) : (
            <ul className="-mx-2 space-y-1">
              {(load.data ?? []).map((x) => (
                <li key={x.schoolId}>
                  <button
                    type="button"
                    onClick={() => update({ school: school === x.schoolId ? "" : x.schoolId })}
                    aria-pressed={school === x.schoolId}
                    className={cn("flex w-full items-center gap-3 rounded-card px-2 py-2.5 text-left transition-colors hover:bg-muted/60", school === x.schoolId && "bg-primary-soft hover:bg-primary-soft")}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-fg-muted">
                      <Building2 className="h-4 w-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body font-semibold text-fg">{x.name}</span>
                      <span className="block text-2xs text-fg-muted">
                        {x.open} open on their desk{x.overdue ? ` · ${x.overdue} overdue` : ""}
                      </span>
                    </span>
                    {x.platform > 0 && <StatusChip tone="ai">{x.platform} for us</StatusChip>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

/* ── One request ──────────────────────────────────────────────────────── */

function SchoolCard({ ticket }: { ticket: SupportTicket & { schoolName?: string } }) {
  const navigate = useNavigate();
  const { takeOver, returnToSchool } = usePlatformSupportActions();
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState("");
  const ours = ticket.desk === "platform";
  return (
    <Card title="School" arrow={{ label: "Open school", onClick: () => navigate(`/platform/schools/${ticket.schoolId}`) }}>
      <p className="text-body text-fg-muted">
        {ours
          ? ticket.escalated
            ? "The school's help desk sent this to you. They still see every message."
            : "The school's admin asked platform support directly."
          : "This is on the school's own help desk. Take it over if they need a hand."}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {!ours && (
          <Button
            size="sm"
            shape="pill"
            disabled={takeOver.isPending}
            onClick={() => takeOver.mutate({ schoolId: ticket.schoolId, id: ticket.id }, { onSuccess: () => toast.success("You've taken this over."), onError: (e) => toast.error(errorText(e)) })}
          >
            <Hand aria-hidden />
            Take over
          </Button>
        )}
        {ours && ticket.escalated && isOpen(ticket.status) && (
          <Button size="sm" variant="outline" shape="pill" onClick={() => setReturning(true)}>
            <Undo2 aria-hidden />
            Hand back to school
          </Button>
        )}
        <Button size="sm" variant="ghost" shape="pill" onClick={() => navigate(`/platform/schools/${ticket.schoolId}`)}>
          Support session
          <ArrowUpRight aria-hidden />
        </Button>
      </div>
      <ActionDialog
        open={returning}
        onClose={() => setReturning(false)}
        icon={Undo2}
        title="Hand back to the school"
        description="The school's help desk takes it from here. Tell them what you found."
        confirm="Hand back"
        busy={returnToSchool.isPending}
        onConfirm={() =>
          returnToSchool.mutate(
            { schoolId: ticket.schoolId, id: ticket.id, note },
            {
              onSuccess: () => {
                toast.success("Handed back to the school.");
                setReturning(false);
              },
              onError: (e) => toast.error(errorText(e)),
            },
          )
        }
      >
        <FormField label="Note for the school">
          <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Fixed on our side — the teacher needs the Exam Coordinator role for 9B." />
        </FormField>
      </ActionDialog>
    </Card>
  );
}

export function PlatformSupportTicketPage() {
  const { schoolId = "", id = "" } = useParams();
  const query = usePlatformTicket(schoolId, id);
  const agents = usePlatformAgents();
  const list = usePlatformTickets();
  const { reply, setStatus, assign, setPriority } = usePlatformSupportActions();
  const t = query.data;
  const schoolName = list.data?.find((r) => r.id === id && r.schoolId === schoolId)?.schoolName;

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Support", to: "/platform/support" }, { label: t?.number ?? "Request" }]}
        title={t?.subject ?? (query.isLoading ? "Loading…" : "Request")}
        description={
          t ? (
            <span className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1">
                <Building2 className="h-3.5 w-3.5" aria-hidden />
                {schoolName ?? "School"}
              </span>
              <span className="tabular-nums">· {t.number}</span>
              <StatusChip tone={t.desk === "platform" ? "ai" : "neutral"}>{t.desk === "platform" ? (t.escalated ? "Sent by help desk" : "From school admin") : "On the school's desk"}</StatusChip>
            </span>
          ) : undefined
        }
      />
      {query.isLoading ? (
        <div className="grid gap-grid xl:grid-cols-[minmax(0,1fr)_22rem]">
          <Skeleton className="h-[32rem] w-full rounded-card" />
          <Skeleton className="h-80 w-full rounded-card" />
        </div>
      ) : query.isError || !t ? (
        <Card>
          <ErrorState title="Couldn't open this request" description={errorText(query.error)} onRetry={() => void query.refetch()} />
        </Card>
      ) : (
        <TicketWorkspace
          ticket={t}
          viewer="platform"
          agents={agents.data ?? []}
          replying={reply.isPending}
          actions={{
            reply: (body, internal) => reply.mutateAsync({ schoolId, id, body, internal }),
            status: (status, resolution) => setStatus.mutateAsync({ schoolId, id, status, resolution }),
            assign: (agentId) => assign.mutateAsync({ schoolId, id, agentId }),
            priority: (priority) => setPriority.mutateAsync({ schoolId, id, priority }),
          }}
          aside={<SchoolCard ticket={t} />}
        />
      )}
    </div>
  );
}
