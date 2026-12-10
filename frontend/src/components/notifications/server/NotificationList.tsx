import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { NotificationEmptyState } from "@/components/notifications/server/NotificationEmptyState";
import { NotificationItem } from "@/components/notifications/server/NotificationItem";
import { Button } from "@/components/ui/button";
import type { AppNotification } from "@/api/types/notifications";

const PAGE_SIZE = 15;

export function NotificationList({
  notifications, selectedIds, onToggleSelect, onOpen, onToggleRead, onArchive, onRestore, serverPage,
  emptyIcon, emptyTitle, emptyDescription, onResetFilters,
}: {
  notifications: AppNotification[];
  selectedIds: string[];
  onToggleSelect: (id: string) => void;
  onOpen: (n: AppNotification) => void;
  onToggleRead: (n: AppNotification) => void;
  onArchive: (n: AppNotification) => void;
  onRestore: (n: AppNotification) => void;
  /** Server-side paging (0-based page): `notifications` is already the current page. */
  serverPage?: { page: number; total: number; pageSize: number; onPage: (page: number) => void };
  emptyIcon: LucideIcon;
  emptyTitle: string;
  emptyDescription: string;
  onResetFilters?: () => void;
}) {
  const [localPage, setLocalPage] = useState(0);
  useEffect(() => { setLocalPage(0); }, [notifications.length]);
  const page = serverPage ? serverPage.page : localPage;
  const setPage = (fn: (p: number) => number) => (serverPage ? serverPage.onPage(fn(page)) : setLocalPage(fn));
  const size = serverPage?.pageSize ?? PAGE_SIZE;
  const total = serverPage ? serverPage.total : notifications.length;

  if (notifications.length === 0) {
    return <NotificationEmptyState icon={emptyIcon} title={emptyTitle} description={emptyDescription} onReset={onResetFilters} />;
  }

  const pageCount = Math.max(1, Math.ceil(total / size));
  const start = page * size;
  const rows = serverPage ? notifications : notifications.slice(start, start + size);

  return (
    <div className="space-y-2">
      {rows.map((n, i) => (
        <div key={n.id} style={{ animationDelay: `${i * 20}ms` }}>
          <NotificationItem
            notification={n}
            selected={selectedIds.includes(n.id)}
            onToggleSelect={() => onToggleSelect(n.id)}
            onOpen={() => onOpen(n)}
            onToggleRead={() => onToggleRead(n)}
            onArchive={() => onArchive(n)}
            onRestore={() => onRestore(n)}
          />
        </div>
      ))}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/60 bg-card px-4 py-3 shadow-elevated">
        <span className="text-[0.75rem] text-muted-foreground">
          Showing {start + 1}–{Math.min(start + size, total)} of {total} notifications
        </span>
        <div className="flex items-center gap-2">
          <span className="text-[0.75rem] text-muted-foreground">Page {page + 1} of {pageCount}</span>
          <Button variant="outline" size="icon" className="h-7 w-7" disabled={page === 0} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-3.5 w-3.5" /></Button>
          <Button variant="outline" size="icon" className="h-7 w-7" disabled={page >= pageCount - 1} onClick={() => setPage((p) => p + 1)}><ChevronRight className="h-3.5 w-3.5" /></Button>
        </div>
      </div>
    </div>
  );
}
