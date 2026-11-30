import { useState } from "react";
import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { ParentAlertsCard } from "@/components/parents/ParentAlertsCard";
import { ParentsByOccupationCard } from "@/components/parents/ParentsByOccupationCard";
import { ParentsOverviewDonut } from "@/components/parents/ParentsOverviewDonut";
import { ParentsSummaryCards } from "@/components/parents/ParentsSummaryCards";
import { ParentsTable } from "@/components/parents/ParentsTable";
import { ParentsToolbar, type ParentsFilters } from "@/components/parents/ParentsToolbar";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/PageHeader";
import { errorMessage } from "@/api/http";
import { ordering, useDebounced, useListState } from "@/api/paged";
import { PARENT_ORDERING, useParentStats, useParentsPage } from "@/api/parents";
import { fromGender } from "@/api/students";
import type { Parent } from "@/api/types/parents";
import { PremiumEmptyState } from "@/components/ui/PremiumEmptyState";
import { PremiumSkeleton } from "@/components/ui/PremiumSkeleton";
import { useAuth } from "@/lib/auth";
import { useSensitiveView } from "@/hooks/audit/useSensitiveView";

const PAGE_SIZE = 10;
type SortField = "parentId" | "name" | "occupation" | "status" | "children";
type SortDir = "asc" | "desc";

const DEFAULTS = {
  search: "", filterOcc: "all", filterGender: "all", filterStatus: "all", filterClass: "all", filterSection: "all",
  sort: "parentId", dir: "asc",
};

export function ParentsPage() {
  const navigate = useNavigate();

  const { hasPermission } = useAuth();
  const statsQuery = useParentStats();
  const stats = statsQuery.data;
  useSensitiveView({ key: "parents:list", module: "students", what: "Viewed the parent phone list" });
  // Search, filters, sort and page live in the URL (reload / back / shared links).
  const list = useListState(DEFAULTS);
  const filters: ParentsFilters = list.state;
  const sortField = list.state.sort as SortField;
  const sortDir = list.state.dir as SortDir;
  const search = useDebounced(filters.search);
  const [selected, setSelected] = useState<Set<string | number>>(new Set());

  const occupationOptions = Object.keys(stats?.by_occupation ?? {}).filter(Boolean).sort();
  const classOptions = stats?.classes ?? [];
  const sectionOptions = [...new Set((stats?.sections ?? [])
    .filter(([c]) => filters.filterClass === "all" || c === filters.filterClass).map(([, sec]) => sec))].sort();

  const parentsQuery = useParentsPage({
    search: search || undefined,
    occupation: filters.filterOcc !== "all" ? filters.filterOcc : undefined,
    gender: filters.filterGender !== "all" ? fromGender(filters.filterGender) : undefined,
    status: filters.filterStatus !== "all" ? filters.filterStatus : undefined,
    student_links__student__class_level__name: filters.filterClass !== "all" ? filters.filterClass : undefined,
    student_links__student__section__name: filters.filterSection !== "all" ? filters.filterSection : undefined,
    ordering: ordering(PARENT_ORDERING, sortField, sortDir),
  }, list.page, PAGE_SIZE);

  function updateFilters(next: Partial<ParentsFilters>) {
    list.update(next);
    setSelected(new Set());
  }
  function resetFilters() {
    list.reset();
    setSelected(new Set());
  }
  function handleSort(field: string) {
    if (sortField === field) list.update({ dir: sortDir === "asc" ? "desc" : "asc" });
    else list.update({ sort: field, dir: "asc" });
  }

  const hasActiveFilter =
    !!filters.search || filters.filterOcc !== "all" || filters.filterGender !== "all" ||
    filters.filterStatus !== "all" || filters.filterClass !== "all" || filters.filterSection !== "all";

  const total = parentsQuery.count;
  const paginated: Parent[] = parentsQuery.rows;

  return (
    <div className="space-y-4">
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <PageHeader
        title={
          <>
            {total} parent{total !== 1 ? "s" : ""}{" "}
            {hasActiveFilter && (
              <span className="text-base font-normal text-muted-foreground">(filtered from {stats?.total ?? total} total)</span>
            )}
          </>
        }
        description="Manage parent and guardian information."
        actions={
          hasPermission("guardian.manage") ? (
          <Button size="sm" className="h-9 gap-1.5 rounded-xl" onClick={() => navigate("/parents/new")}>
            <Plus className="h-4 w-4" /> New Parent
          </Button>
          ) : undefined
        }
      />

      {parentsQuery.isError && (
        <PremiumEmptyState title="Couldn't load parents" description={errorMessage(parentsQuery.error)}
          action={<Button size="sm" variant="outline" onClick={() => parentsQuery.refetch()}>Try again</Button>} />
      )}
      {parentsQuery.isLoading && <PremiumSkeleton className="h-72 w-full rounded-2xl" />}
      {parentsQuery.isSuccess && (<>
      {/* ── Summary ─────────────────────────────────────────────────────── */}
      {stats && <ParentsSummaryCards stats={stats} />}

      {/* ── Overview: occupation breakdown + alerts ────────────────────── */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="lg:col-span-5">
          {stats && <ParentsOverviewDonut stats={stats} />}
        </div>
        <div className="lg:col-span-4">
          {stats && <ParentsByOccupationCard stats={stats} />}
        </div>
        <div className="lg:col-span-3">
          {stats && <ParentAlertsCard stats={stats} />}
        </div>
      </div>

      {/* ── Filters ─────────────────────────────────────────────────────── */}
      <ParentsToolbar
        filters={filters}
        onFiltersChange={updateFilters}
        hasActiveFilter={hasActiveFilter}
        onReset={resetFilters}
        occupationOptions={occupationOptions}
        classOptions={classOptions}
        sectionOptions={sectionOptions}
      />

      {/* ── Table ───────────────────────────────────────────────────────── */}
      <ParentsTable
        rows={paginated}
        sortField={sortField}
        sortDir={sortDir}
        onSort={handleSort}
        selected={selected}
        onSelectionChange={setSelected}
        pagination={{ page: list.page, pageSize: PAGE_SIZE, total, onPage: (p) => { list.setPage(p); setSelected(new Set()); }, itemLabel: "parents" }}
        hasActiveFilter={hasActiveFilter}
        onResetFilters={resetFilters}
      />
      </>)}
    </div>
  );
}
