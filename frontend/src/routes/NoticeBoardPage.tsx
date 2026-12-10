import { useState, useCallback } from "react";
import { LayoutGrid, List } from "lucide-react";
import { NoticeSummaryCards } from "@/components/notices/NoticeSummaryCards";
import { NoticeToolbar, EMPTY_FILTERS } from "@/components/notices/NoticeToolbar";
import { NoticeCardGrid }  from "@/components/notices/NoticeCardGrid";
import { NoticeTable }     from "@/components/notices/NoticeTable";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { PremiumEmptyState } from "@/components/ui/PremiumEmptyState";
import { PremiumSkeleton } from "@/components/ui/PremiumSkeleton";
import { AUDIENCE_VALUE, NOTICE_ORDERING, useNoticesPage, useNoticeStats } from "@/api/notices";
import { ordering, useDebounced } from "@/api/paged";
import { errorMessage } from "@/api/http";
import type { AudienceType } from "@/api/types/notices";
import type { NoticeFilters } from "@/components/notices/NoticeToolbar";
import { cn } from "@/lib/utils";

type ViewMode = "card" | "table";

export function NoticeBoardPage() {
  const [view,    setView]    = useState<ViewMode>("card");
  const [filters, setFilters] = useState<NoticeFilters>(EMPTY_FILTERS);

  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ field: string; dir: "asc" | "desc" }>({ field: "id", dir: "desc" });
  const onChange  = useCallback((f: NoticeFilters) => { setFilters(f); setPage(1); }, []);
  const onClear   = useCallback(() => { setFilters(EMPTY_FILTERS); setPage(1); }, []);
  const onSort = (field: string) => {
    setSort((s) => (s.field === field ? { field, dir: s.dir === "asc" ? "desc" : "asc" } : { field, dir: "asc" }));
    setPage(1);
  };
  const changeView = (v: ViewMode) => { setView(v); setPage(1); };

  const search = useDebounced(filters.search);
  const pageSize = view === "card" ? 9 : 10;
  const stats = useNoticeStats();
  const query = useNoticesPage({
    search: search || undefined,
    category: filters.category ? filters.category.toLowerCase() : undefined,
    audience: filters.audience ? AUDIENCE_VALUE[filters.audience as AudienceType] : undefined,
    priority: filters.priority ? filters.priority.toLowerCase() : undefined,
    status: filters.status ? filters.status.toLowerCase() : undefined,
    publish_at__date__gte: filters.dateFrom || undefined,
    publish_at__date__lte: filters.dateTo || undefined,
    ordering: view === "table" ? ordering(NOTICE_ORDERING, sort.field, sort.dir) : "-pinned,-created_at",
  }, page, pageSize);
  const filtered = query.rows;
  const server = { page, total: query.count, pageSize, onPage: setPage };

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader description="Manage school notices, announcements, and circulars" />

      {query.isError && (
        <PremiumEmptyState title="Couldn't load notices" description={errorMessage(query.error)}
          action={<Button size="sm" variant="outline" onClick={() => query.refetch()}>Try again</Button>} />
      )}
      {query.isLoading && <PremiumSkeleton className="h-72 w-full rounded-2xl" />}
      {query.isSuccess && (<>
      {/* Summary KPIs */}
      {stats.data && <NoticeSummaryCards stats={stats.data} />}

      {/* Toolbar */}
      <NoticeToolbar
        filters={filters} onChange={onChange} onClear={onClear}
        total={stats.data?.total ?? query.count} filtered={query.count}
      />

      {/* View toggle */}
      <div className="flex items-center justify-between">
        <p className="text-[0.75rem] text-muted-foreground">
          {query.count} notice{query.count !== 1 ? "s" : ""}
        </p>

        <div className="relative flex rounded-lg border border-border overflow-hidden">
          {/* Sliding background */}
          <div
            className={cn(
              "absolute top-0 bottom-0 w-1/2 bg-primary transition-transform duration-200 ease-out",
              view === "table" ? "translate-x-full" : "translate-x-0",
            )}
          />
          {([["card", LayoutGrid, "Card View"], ["table", List, "Table View"]] as const).map(([v, Icon, label]) => (
            <button
              key={v}
              onClick={() => changeView(v)}
              className={cn(
                "relative z-10 flex items-center gap-1.5 px-4 py-2 text-[0.75rem] font-medium transition-colors",
                view === v ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {view === "card"
        ? <NoticeCardGrid notices={filtered} server={server} />
        : <NoticeTable    notices={filtered} server={{ ...server, sort: sort.field, dir: sort.dir, onSort }} />}
      </>)}
    </div>
  );
}
