import { useState } from "react";
import { Archive, Bell, MailWarning, SearchX } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { NotificationDetailsPanel } from "@/components/notifications/server/NotificationDetailsPanel";
import { NotificationList } from "@/components/notifications/server/NotificationList";
import { NotificationSummaryCards } from "@/components/notifications/server/NotificationSummaryCards";
import { NotificationTabs, type NotificationTab } from "@/components/notifications/server/NotificationTabs";
import {
  DEFAULT_NOTIFICATION_FILTERS, NotificationToolbar, type NotificationFilters,
} from "@/components/notifications/server/NotificationToolbar";
import { Reveal } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { PremiumEmptyState } from "@/components/ui/PremiumEmptyState";
import { PremiumSkeleton } from "@/components/ui/PremiumSkeleton";
import { useNotificationActions, useNotificationsPage, useNotificationStats } from "@/api/notifications";
import { useDebounced } from "@/api/paged";
import { errorMessage } from "@/api/http";
import type { AppNotification } from "@/api/types/notifications";
import { useAuth } from "@/lib/auth";

export function ServerNotificationsPage() {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const actions = useNotificationActions();
  const [tab, setTabState] = useState<NotificationTab>("all");
  const [search, setSearchState] = useState("");
  const [filters, setFiltersState] = useState<NotificationFilters>(DEFAULT_NOTIFICATION_FILTERS);
  const [page, setPage] = useState(0);
  const setTab = (v: NotificationTab) => { setTabState(v); setPage(0); };
  const setSearch = (v: string) => { setSearchState(v); setPage(0); };
  const setFilters = (v: NotificationFilters | ((f: NotificationFilters) => NotificationFilters)) => { setFiltersState(v); setPage(0); };
  const q = useDebounced(search);
  const counts = useNotificationStats();
  // The tab, filters and search are applied by the server; one page is loaded.
  const query = useNotificationsPage({
    tab: tab === "all" ? undefined : tab,
    search: q.trim() || undefined,
    category: filters.category !== "all" ? filters.category.toLowerCase() : undefined,
    priority: filters.priority !== "all" ? filters.priority.toLowerCase() : undefined,
    status: filters.status !== "all" ? filters.status : undefined,
    type: filters.type !== "all" ? filters.type.toLowerCase() : undefined,
    created_within_days: filters.dateRange === "today" ? 1 : filters.dateRange === "7d" ? 7 : filters.dateRange === "30d" ? 30 : undefined,
  }, page + 1, 15);
  const notifications = query.rows;
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detailsId, setDetailsId] = useState<string | null>(null);

  const detailsNotification = notifications.find((n) => n.id === detailsId) ?? null;
  const fail = (e: unknown) => toast.error(errorMessage(e));

  const filtered = notifications;

  function toggleSelect(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function openDetails(n: AppNotification) {
    setDetailsId(n.id);
    if (n.status === "unread") actions.read.mutate(n.id, { onError: fail });
  }

  function toggleRead(n: AppNotification) {
    (n.status === "unread" ? actions.read : actions.unread).mutate(n.id, { onError: fail });
  }

  function archive(n: AppNotification) {
    actions.archive.mutate(n.id, { onSuccess: () => toast.success("Notification archived."), onError: fail });
  }

  function restore(n: AppNotification) {
    actions.restore.mutate(n.id, { onSuccess: () => toast.success("Notification restored."), onError: fail });
  }

  function markAllRead() {
    actions.readAll.mutate(undefined, {
      onSuccess: (r) => toast.success(r.marked ? `${r.marked} marked as read.` : "Everything was already read."),
      onError: fail,
    });
  }

  async function archiveSelected() {
    const ids = selectedIds;
    try {
      await Promise.all(ids.map((id) => actions.archive.mutateAsync(id)));
      toast.success(`${ids.length} notification(s) archived.`);
      setSelectedIds([]);
    } catch (e) {
      fail(e);
    }
  }

  function resetFilters() {
    setSearch("");
    setFilters(DEFAULT_NOTIFICATION_FILTERS);
  }

  const emptyContent = search.trim()
    ? { icon: SearchX, title: "No matching notifications", description: "Try a different search term or reset your filters." }
    : tab === "unread"
    ? { icon: MailWarning, title: "No unread notifications", description: "You're all caught up — nothing new to review." }
    : tab === "archived"
    ? { icon: Archive, title: "No archived notifications", description: "Notifications you archive will appear here." }
    : { icon: Bell, title: "No notifications", description: "Nothing matches the current filters right now." };

  if (query.isLoading) return <PremiumSkeleton className="h-96 w-full rounded-2xl" />;
  if (query.isError) {
    return <PremiumEmptyState title="Couldn't load notifications" description={errorMessage(query.error)}
      action={<Button size="sm" variant="outline" onClick={() => query.refetch()}>Try again</Button>} />;
  }

  return (
    <div className="space-y-4">
      {counts.data && <NotificationSummaryCards counts={counts.data} />}

      <Reveal delay={60} className="overflow-x-auto">
        <NotificationTabs counts={counts.data} value={tab} onValueChange={setTab} />
      </Reveal>

      <NotificationToolbar
        search={search} onSearchChange={setSearch}
        filters={filters} onFiltersChange={setFilters}
        selectedCount={selectedIds.length}
        onMarkAllRead={markAllRead}
        onArchiveSelected={archiveSelected}
        onRefresh={() => { setSelectedIds([]); query.refetch(); }}
        onOpenSettings={() => (hasPermission("settings.manage")
          ? navigate("/settings/notifications")
          : toast.info("Notification channels and events are set by your school administrator."))}
      />

      <NotificationList
        notifications={filtered}
        serverPage={{ page, total: query.count, pageSize: 15, onPage: setPage }}
        selectedIds={selectedIds}
        onToggleSelect={toggleSelect}
        onOpen={openDetails}
        onToggleRead={toggleRead}
        onArchive={archive}
        onRestore={restore}
        emptyIcon={emptyContent.icon}
        emptyTitle={emptyContent.title}
        emptyDescription={emptyContent.description}
        onResetFilters={resetFilters}
      />

      <NotificationDetailsPanel
        notification={detailsNotification}
        open={detailsId !== null}
        onOpenChange={(open) => { if (!open) setDetailsId(null); }}
        onToggleRead={toggleRead}
        onArchive={archive}
        onRestore={restore}
      />
    </div>
  );
}
