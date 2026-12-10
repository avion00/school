import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { CreateTicketModal } from "@/components/helpdesk/CreateTicketModal";
import { useTicketHandlers } from "@/components/helpdesk/useTicketHandlers";
import { Button } from "@/components/ui/button";
import { PremiumEmptyState } from "@/components/ui/PremiumEmptyState";
import { PremiumSkeleton } from "@/components/ui/PremiumSkeleton";
import {
  CATEGORY_VALUE, DEPARTMENT_VALUE, PRIORITY_VALUE, SLA_VALUE, SOURCE_VALUE, STATUS_VALUE, useAgents, useTicketStats,
  useTicketsPage,
} from "@/api/helpdesk";
import { useDebounced } from "@/api/paged";
import { errorMessage } from "@/api/http";
import { HelpDeskSummaryCards } from "@/components/helpdesk/HelpDeskSummaryCards";
import { DEFAULT_TICKET_FILTERS, HelpDeskToolbar, type TicketFilters } from "@/components/helpdesk/HelpDeskToolbar";
import { SupportAnalytics } from "@/components/helpdesk/SupportAnalytics";
import { TicketCategoryCards } from "@/components/helpdesk/TicketCategoryCards";
import { TicketDetailsDrawer } from "@/components/helpdesk/TicketDetailsDrawer";
import { TicketInboxTable, type TicketAction } from "@/components/helpdesk/TicketInboxTable";
import { Reveal, SlidingTabs } from "@/components/motion";
import type { SupportTicket, TicketPriority, TicketStatus } from "@/api/types/helpdesk";

const ROLE_TABS = [
  { value: "all", label: "All Tickets" },
  { value: "Student", label: "Students" },
  { value: "Parent", label: "Parents" },
  { value: "Teacher", label: "Teachers" },
  { value: "Staff", label: "Staff" },
  { value: "Principal", label: "Principal" },
  { value: "technical", label: "Technical" },
];

const INBOX_PAGE_SIZE = 10;

export function HelpDeskPage() {
  const navigate = useNavigate();
  const [roleTab, setRoleTabState] = useState("all");
  const [search, setSearchState] = useState("");
  const [filters, setFiltersState] = useState<TicketFilters>(DEFAULT_TICKET_FILTERS);
  const [page, setPage] = useState(1);
  // Any change of tab, search or filter starts again from the first page.
  const setRoleTab = (v: string) => { setRoleTabState(v); setPage(1); };
  const setSearch = (v: string) => { setSearchState(v); setPage(1); };
  const setFilters = (v: TicketFilters | ((f: TicketFilters) => TicketFilters)) => { setFiltersState(v); setPage(1); };
  const q = useDebounced(search);
  const agents = useAgents().data ?? [];
  const stats = useTicketStats();

  // Everything is filtered by the server; only one page of tickets is loaded.
  const params = {
    search: q.trim() || undefined,
    category__in: roleTab === "technical" ? [CATEGORY_VALUE["Technical Bug"], CATEGORY_VALUE["Account/Login Issue"]].join(",")
      : filters.category !== "all" ? CATEGORY_VALUE[filters.category as keyof typeof CATEGORY_VALUE] : undefined,
    requester_role: roleTab !== "all" && roleTab !== "technical" ? roleTab : filters.role !== "all" ? filters.role : undefined,
    status: filters.status !== "all" ? STATUS_VALUE[filters.status as keyof typeof STATUS_VALUE] : undefined,
    priority: filters.priority !== "all" ? PRIORITY_VALUE[filters.priority as keyof typeof PRIORITY_VALUE] : undefined,
    unassigned: filters.assignedTo === "unassigned" ? 1 : undefined,
    assignee: filters.assignedTo === "all" || filters.assignedTo === "unassigned" ? undefined
      : agents.find((a) => a.name === filters.assignedTo)?.id,
    sla: filters.slaStatus !== "all" ? SLA_VALUE[filters.slaStatus as keyof typeof SLA_VALUE] : undefined,
    department: filters.department !== "all" ? DEPARTMENT_VALUE[filters.department as keyof typeof DEPARTMENT_VALUE] : undefined,
    source: filters.source !== "all" ? SOURCE_VALUE[filters.source as keyof typeof SOURCE_VALUE] : undefined,
    created_within_days: filters.dateRange === "today" ? 1 : filters.dateRange === "7d" ? 7 : filters.dateRange === "30d" ? 30 : undefined,
  };
  const query = useTicketsPage(params, page, INBOX_PAGE_SIZE);
  const tickets = query.rows;
  const h = useTicketHandlers(tickets);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [drawerTicketId, setDrawerTicketId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState("details");
  const [createOpen, setCreateOpen] = useState(false);

  const drawerTicket = tickets.find((t) => t.id === drawerTicketId) ?? null;

  const filteredTickets = tickets;

  function toggleSelect(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }
  function toggleSelectAll(ids: string[], checked: boolean) {
    setSelectedIds((prev) => (checked ? Array.from(new Set([...prev, ...ids])) : prev.filter((id) => !ids.includes(id))));
  }

  function openTicket(ticket: SupportTicket, action?: TicketAction) {
    setDrawerTicketId(ticket.id);
    setDrawerTab(action === "assign" || action === "resolve" ? "assign" : "details");
  }

  function quickAction(ticket: SupportTicket, action: TicketAction) {
    if (action === "escalate" || action === "close") h.quickAction(ticket, action);
  }

  const sendMessage = h.sendMessage;
  const assignTicket = h.assignTicket;
  const statusChange = h.statusChange;
  const escalateTicket = h.escalateTicket;

  function bulkAssign(assigneeName: string) {
    const ids = selectedIds;
    void h.bulk(ids, (t) => h.assignTo(t, assigneeName), `assigned to ${assigneeName}`).then(() => setSelectedIds([]));
  }
  function bulkPriority(priority: TicketPriority) {
    const ids = selectedIds;
    void h.bulk(ids, (t) => h.moveTo(t, t.status === "New" ? "Open" : t.status, "", priority), `set to ${priority}`)
      .then(() => setSelectedIds([]));
  }
  function bulkStatus(status: TicketStatus) {
    const ids = selectedIds;
    void h.bulk(ids, (t) => h.moveTo(t, status), `moved to ${status}`).then(() => setSelectedIds([]));
  }
  function bulkClose() {
    const ids = selectedIds;
    void h.bulk(ids, (t) => h.moveTo(t, "Closed"), "closed").then(() => setSelectedIds([]));
  }

  if (query.isLoading) return <PremiumSkeleton className="h-96 w-full rounded-2xl" />;
  if (query.isError) {
    return <PremiumEmptyState title="Couldn't load tickets" description={errorMessage(query.error)}
      action={<Button size="sm" variant="outline" onClick={() => query.refetch()}>Try again</Button>} />;
  }

  return (
    <div className="space-y-4">
      {stats.data && <HelpDeskSummaryCards stats={stats.data} />}

      <Reveal delay={60} className="overflow-x-auto">
        <SlidingTabs value={roleTab} onValueChange={setRoleTab} options={ROLE_TABS} className="w-max" />
      </Reveal>

      <HelpDeskToolbar
        search={search} onSearchChange={setSearch}
        filters={filters} onFiltersChange={setFilters}
        resultCount={query.count}
        onNewTicket={() => setCreateOpen(true)}
      />

      <TicketInboxTable
        tickets={filteredTickets}
        serverPage={{ page, total: query.count, pageSize: INBOX_PAGE_SIZE, onPage: setPage }}
        selectedIds={selectedIds}
        onToggleSelect={toggleSelect}
        onToggleSelectAll={toggleSelectAll}
        onOpenTicket={openTicket}
        onQuickAction={quickAction}
        onBulkAssign={bulkAssign}
        onBulkPriority={bulkPriority}
        onBulkStatus={bulkStatus}
        onBulkClose={bulkClose}
      />

      <div>
        <h2 className="mb-3 text-[0.875rem] font-semibold text-foreground">Help by Category</h2>
        {stats.data && <TicketCategoryCards stats={stats.data} />}
      </div>

      <div>
        <h2 className="mb-3 text-[0.875rem] font-semibold text-foreground">Support Analytics</h2>
        {stats.data && <SupportAnalytics stats={stats.data} />}
      </div>

      <TicketDetailsDrawer
        ticket={drawerTicket}
        open={drawerTicketId !== null}
        onOpenChange={(open) => { if (!open) setDrawerTicketId(null); }}
        defaultTab={drawerTab}
        onSendMessage={sendMessage}
        onAssign={assignTicket}
        onStatusChange={statusChange}
        onEscalate={escalateTicket}
      />

      <CreateTicketModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(id) => setDrawerTicketId(id)}
        onOpenFullPage={() => { setCreateOpen(false); navigate("/help/tickets/new"); }}
      />
    </div>
  );
}
