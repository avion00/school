import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Clock, FileBadge, FileSpreadsheet, FileText, LayoutGrid, LayoutTemplate, List, MoreVertical, Plus, Printer, Search, SearchX, Sparkles, Star, Wand2, X } from "lucide-react";

import { AREA, lastRun, letterIcon, OCCASIONS, REPORT_ICON } from "@/components/reports/meta";
import { ReportsPage } from "@/components/reports/ReportsPage";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Dropdown } from "@/components/ui/Dropdown";
import { IconButton } from "@/components/ui/icon-button";
import { Pagination } from "@/components/ui/Pagination";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconTile } from "@/components/ui/IconTile";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { useAskResult, useLetterTemplates, useLibrary, useReportReference, useToggleFavorite } from "@/hooks/reports/useReports";
import { useUrlState } from "@/hooks/useUrlState";
import { useAuth } from "@/lib/auth";
import { formatCount } from "@/lib/format";
import { canAccess } from "@/lib/reports/access";
import { optionsFor, reportPath } from "@/lib/reports/filters";
import { cn } from "@/lib/utils";
import type { AskResult, FilterValues, LibraryReport, ReportArea, ReportOccasion, ReportReference } from "@/types/reports";

const AREAS: { value: ReportArea | "all"; label: string }[] = [
  { value: "all", label: "All areas" },
  { value: "students", label: "Students" },
  { value: "attendance", label: "Attendance" },
  { value: "exams", label: "Exams" },
  { value: "fees", label: "Fees" },
  { value: "staff", label: "Staff" },
  { value: "official", label: "Official" },
];

const SUGGESTIONS = ["Absent today", "Fee day book", "Mark ledger", "Class list with contacts", "Attendance register"];
const OCCASION_LABEL = Object.fromEntries(OCCASIONS.map((o) => [o.value, o.label])) as Record<ReportOccasion, string>;
const PAGE = 12;
/** The pill tabs; year-end, official and anytime reports are under All (official also by area). */
const TABS: ReportOccasion[] = ["daily", "monthly", "term-end"];
const WEEK_MS = 7 * 86_400_000;

/** What the search understood, as chips that can be changed or removed. */
function SearchSummary({
  result,
  reference,
  filters,
  onFilters,
  onClear,
}: {
  result: AskResult;
  reference: ReportReference | null | undefined;
  filters: FilterValues;
  onFilters: (next: FilterValues) => void;
  onClear: () => void;
}) {
  const editable = Object.keys(filters).filter((key) => key === "classId" || key === "sectionId" || key === "exam");
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-tile bg-ai-soft/50 px-3 py-2" aria-live="polite">
      <Sparkles className="h-4 w-4 text-ai" aria-hidden />
      <p className="text-sm font-medium text-fg">
        {result.kind === "reports" ? "Reports for" : result.kind === "builder" ? "No ready report fits" : "Nothing found for"} “{result.query}”
      </p>
      {editable.map((key) => {
        const def = { key, kind: key === "classId" ? ("class" as const) : key === "sectionId" ? ("section" as const) : ("exam" as const), label: key, required: true };
        return (
          <span key={key} className="flex items-center gap-1">
            {reference && <PremiumSelect size="pill" aria-label={def.kind} value={filters[key]} options={optionsFor(def, filters, reference)} onChange={(v) => onFilters({ ...filters, [key]: v })} />}
            <button
              type="button"
              aria-label={`Remove the ${def.kind} filter`}
              className="rounded-pill p-1 text-fg-muted hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
              onClick={() => onFilters(Object.fromEntries(Object.entries(filters).filter(([k]) => k !== key && !(key === "classId" && k === "sectionId"))))}
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </span>
        );
      })}
      {result.understood
        .filter((u) => !["classId", "sectionId", "exam"].includes(u.key))
        .map((u) => (
          <StatusChip key={u.key} tone="ai" size="md">
            {u.label}
          </StatusChip>
        ))}
      <Button variant="ghost" size="sm" shape="pill" className="ml-auto" onClick={onClear}>
        <X aria-hidden /> Clear search
      </Button>
    </div>
  );
}

/* ── Table ────────────────────────────────────────────────────────────── */

function StarButton({ report, onToggle }: { report: LibraryReport; onToggle: (id: string) => void }) {
  return (
    <button
      type="button"
      aria-pressed={report.favorite}
      aria-label={report.favorite ? `Remove ${report.name} from favorites` : `Add ${report.name} to favorites`}
      title={report.favorite ? "Remove from favorites" : "Add to favorites"}
      onClick={(e) => {
        e.stopPropagation();
        onToggle(report.id);
      }}
      className="grid h-8 w-8 place-items-center rounded-full text-fg-muted transition-transform duration-fast hover:bg-surface-muted hover:text-accent-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 active:scale-90"
    >
      <Star className={cn("h-4 w-4", report.favorite && "fill-accent-gold text-accent-gold")} aria-hidden />
    </button>
  );
}

function ReportTable({ rows, filters, onToggle, page, onPage }: { rows: LibraryReport[]; filters: FilterValues; onToggle: (id: string) => void; page: number; onPage: (p: number) => void }) {
  const navigate = useNavigate();
  // A search's choices (class, exam) carry into each report that has them.
  const applied = (r: LibraryReport) => {
    const keys = new Set(r.filters.map((f) => f.key));
    return Object.fromEntries(Object.entries(filters).filter(([k]) => keys.has(k)));
  };
  const columns: DataTableColumn<LibraryReport>[] = [
    {
      key: "name",
      header: "Report",
      card: "title",
      sortValue: (r) => r.name,
      render: (r) => (
        <span className="flex min-w-0 max-w-[34rem] items-center gap-3">
          <IconTile icon={REPORT_ICON[r.icon]} size="sm" className={AREA[r.area].tile} />
          <span className="min-w-0">
            <span className="block truncate font-medium text-fg">{r.name}</span>
            <span className="line-clamp-1 text-xs text-fg-muted">{r.description}</span>
          </span>
        </span>
      ),
    },
    { key: "area", header: "Area", sortValue: (r) => r.area, render: (r) => <span className={cn("inline-flex rounded-pill px-2.5 py-0.5 text-xs font-medium", AREA[r.area].tile)}>{AREA[r.area].label}</span> },
    { key: "when", header: "When", showFrom: 860, sortValue: (r) => r.occasion, render: (r) => <span className="text-fg-muted">{OCCASION_LABEL[r.occasion]}</span> },
    {
      key: "last",
      header: "Last run",
      showFrom: 1000,
      sortValue: (r) => r.lastRunAt ?? "",
      render: (r) => (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-fg-muted">
          <Clock className="h-3.5 w-3.5" aria-hidden /> {lastRun(r.lastRunAt)}
        </span>
      ),
    },
  ];
  return (
    <DataTable
      caption="Reports"
      density="compact"
      cardsOnPhone
      columns={columns}
      rows={rows.slice((page - 1) * PAGE, page * PAGE)}
      rowKey={(r) => r.id}
      rowLabel={(r) => r.name}
      onRowClick={(r) => navigate(reportPath(r.id, applied(r)))}
      pagination={rows.length > PAGE ? { page, pageSize: PAGE, total: rows.length, onPageChange: onPage, itemLabel: "reports" } : undefined}
      empty={{ title: "No report matches", description: "Try other words, or choose another time or area.", icon: SearchX }}
      rowActions={(r) => (
        <span className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button asChild size="xs" shape="pill">
            <Link to={reportPath(r.id, applied(r))} aria-label={`Run ${r.name}`}>
              Run
            </Link>
          </Button>
          <StarButton report={r} onToggle={onToggle} />
          <FormatMenu report={r} params={applied(r)} />
        </span>
      )}
    />
  );
}

function FormatMenu({ report, params }: { report: LibraryReport; params: FilterValues }) {
  const navigate = useNavigate();
  return (
    <Dropdown<"print" | "pdf" | "excel">
      onSelect={(action) => navigate(reportPath(report.id, { ...params, do: action }))}
      trigger={<IconButton icon={MoreVertical} size="sm" label={`Get ${report.name} as…`} />}
      items={[
        { value: "print", label: "Print", icon: Printer },
        { value: "pdf", label: "Download PDF", icon: FileText },
        { value: "excel", label: "Download Excel", icon: FileSpreadsheet },
      ]}
    />
  );
}

function ReportTile({ report: r, params, onToggle }: { report: LibraryReport; params: FilterValues; onToggle: (id: string) => void }) {
  const navigate = useNavigate();
  const to = reportPath(r.id, params);
  return (
    <article
      onClick={() => navigate(to)}
      className="group flex h-full cursor-pointer flex-col rounded-card border border-border bg-surface p-4 transition-[border-color,box-shadow,transform] duration-fast hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-card motion-reduce:hover:translate-y-0"
    >
      <div className="flex items-start gap-3">
        <IconTile icon={REPORT_ICON[r.icon]} className={AREA[r.area].tile} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold text-fg">{r.name}</h3>
          <span className={cn("mt-1 inline-flex rounded-pill px-2 py-px text-2xs font-medium", AREA[r.area].tile)}>{AREA[r.area].label}</span>
        </div>
        <span onClick={(e) => e.stopPropagation()}>
          <StarButton report={r} onToggle={onToggle} />
        </span>
      </div>
      <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-xs leading-relaxed text-fg-muted">{r.description}</p>
      <div className="mt-4 flex items-center gap-2 border-t border-border/60 pt-3" onClick={(e) => e.stopPropagation()}>
        <span className="flex min-w-0 flex-1 items-center gap-1.5 text-2xs text-fg-muted">
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="truncate">{lastRun(r.lastRunAt)}</span>
        </span>
        <FormatMenu report={r} params={params} />
        <Button asChild size="xs" shape="pill">
          <Link to={to} aria-label={`Run ${r.name}`}>
            Run <ArrowRight aria-hidden />
          </Link>
        </Button>
      </div>
    </article>
  );
}

function ReportGrid({ rows, filters, onToggle, page, onPage }: { rows: LibraryReport[]; filters: FilterValues; onToggle: (id: string) => void; page: number; onPage: (p: number) => void }) {
  if (!rows.length) return <EmptyState compact icon={SearchX} title="No report matches" description="Try other words, or choose another time or area." />;
  const applied = (r: LibraryReport) => {
    const keys = new Set(r.filters.map((f) => f.key));
    return Object.fromEntries(Object.entries(filters).filter(([k]) => keys.has(k)));
  };
  return (
    <div className="space-y-4">
      <Stagger className="grid grid-cols-1 gap-3 sm:grid-cols-2 min-[1760px]:grid-cols-3">
        {rows.slice((page - 1) * PAGE, page * PAGE).map((r) => (
          <StaggerItem key={r.id}>
            <ReportTile report={r} params={applied(r)} onToggle={onToggle} />
          </StaggerItem>
        ))}
      </Stagger>
      {rows.length > PAGE && <Pagination page={page} pageSize={PAGE} total={rows.length} onPageChange={onPage} itemLabel="reports" />}
    </div>
  );
}

/* ── Side cards ───────────────────────────────────────────────────────── */

function FavoritesCard({ reports }: { reports: LibraryReport[] }) {
  return (
    <Card className="p-0">
      <div className="flex items-center justify-between border-b border-border/70 px-card py-4">
        <div>
          <h2 className="text-base font-semibold text-fg">Favorites</h2>
          <p className="text-xs text-fg-muted">Your starred reports</p>
        </div>
        <span className="grid h-7 min-w-7 place-items-center rounded-full bg-surface-muted px-2 text-xs font-semibold tabular text-fg">{reports.length}</span>
      </div>
      {reports.length ? (
        <ul className="divide-y divide-border/60 px-2 py-1">
          {reports.map((r) => (
            <li key={r.id}>
              <Link to={reportPath(r.id)} className="group flex items-center gap-3 rounded-control px-2 py-2.5 transition-colors duration-fast hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                <IconTile icon={REPORT_ICON[r.icon]} size="sm" className={AREA[r.area].tile} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-fg">{r.name}</span>
                  <span className="block truncate text-2xs text-fg-muted">{lastRun(r.lastRunAt)}</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-fg-muted transition-transform duration-fast group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="px-card py-6">
          <EmptyState compact icon={Star} title="No favorites yet" description="Choose the star on a report to keep it here." />
        </div>
      )}
      {reports.length > 0 && <p className="border-t border-border/60 px-card py-2.5 text-2xs text-fg-muted">Choose the star on any report to add or remove it.</p>}
    </Card>
  );
}

function CertificatesCard() {
  const templates = useLetterTemplates();
  const ready = (templates.data ?? []).filter((s) => s.template.status !== "draft");
  return (
    <Card className="p-0">
      <div className="flex items-center justify-between gap-2 border-b border-border/70 px-card py-4">
        <div>
          <h2 className="text-base font-semibold text-fg">Certificates & Letters</h2>
          <p className="text-xs text-fg-muted">Issue on the school letterhead</p>
        </div>
        <Button asChild variant="ghost" size="sm" shape="pill">
          <Link to="/reports/certificates">
            Open <ArrowRight aria-hidden />
          </Link>
        </Button>
      </div>
      <ul className="divide-y divide-border/60 px-2 py-1">
        {templates.isPending
          ? [0, 1, 2, 3].map((i) => (
              <li key={i} className="px-2 py-2.5">
                <Skeleton className="h-8 w-full rounded-control" />
              </li>
            ))
          : ready.slice(0, 5).map(({ template: t, issued }) => (
              <li key={t.type}>
                <Link to={`/reports/certificates?type=${t.type}`} className="group flex items-center gap-3 rounded-control px-2 py-2.5 transition-colors duration-fast hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                  <IconTile icon={letterIcon(t.icon)} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{t.label}</span>
                  <span className="shrink-0 text-2xs tabular text-fg-muted">{issued} this year</span>
                </Link>
              </li>
            ))}
      </ul>
      <div className="flex items-center justify-between gap-2 border-t border-border/60 px-card py-2.5">
        <span className="text-2xs text-fg-muted">{ready.length ? `${ready.length} documents ready` : ""}</span>
        <Link to="/reports/templates" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
          <LayoutTemplate className="h-3.5 w-3.5" aria-hidden /> Templates
        </Link>
      </div>
    </Card>
  );
}

/* ── Page ─────────────────────────────────────────────────────────────── */

/** /reports/library: every report in one table, found by search, time or area. */
export function ReportsLibraryPage() {
  const [url, setUrl] = useUrlState({ occasion: "all", area: "all", q: "", page: "1", view: "grid" });
  const view = url.view === "list" ? "list" : "grid";
  const { hasPermission } = useAuth();
  const library = useLibrary();
  const reference = useReportReference();
  const toggle = useToggleFavorite();
  const ask = useAskResult(url.q);
  const [text, setText] = useState(url.q);
  const [filters, setFilters] = useState<FilterValues>({});

  useEffect(() => setText(url.q), [url.q]);
  const found = url.q ? ask.data : undefined;
  useEffect(() => setFilters(found?.kind === "reports" ? found.filters : {}), [found]);

  const occasion = url.occasion === "all" || TABS.includes(url.occasion as ReportOccasion) ? (url.occasion as ReportOccasion | "all") : "all";
  const area = AREAS.some((a) => a.value === url.area) ? (url.area as ReportArea | "all") : "all";
  const page = Math.max(1, Number(url.page) || 1);
  const search = (q: string) => {
    setText(q);
    setUrl({ q: q.trim(), page: "1" });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    search(text);
  };

  // Reports this role can't open are left out everywhere, counts included.
  const allowed = useMemo(() => (library.data?.reports ?? []).filter((r) => canAccess(r, hasPermission)), [library.data, hasPermission]);
  const inArea = allowed.filter((r) => area === "all" || r.area === area);
  const rows = useMemo(() => {
    if (found?.kind === "reports") return found.reportIds.map((id) => allowed.find((r) => r.id === id)).filter((r): r is LibraryReport => r !== undefined);
    if (found) return [];
    return allowed.filter((r) => (occasion === "all" || r.occasion === occasion) && (area === "all" || r.area === area));
  }, [allowed, found, occasion, area]);

  const favorites = allowed.filter((r) => r.favorite);
  const now = Date.now();
  const recent = allowed.filter((r) => r.lastRunAt && now - Date.parse(r.lastRunAt) < WEEK_MS).length;
  const areas = new Set(allowed.map((r) => r.area)).size;
  const viewKey = found ? `q:${found.query}|${view}` : `${occasion}|${area}|${view}|${page}`;

  return (
    <ReportsPage
      crumbs={[{ label: "Reports Library" }]}
      title="Reports Library"
      description="Find any report in seconds, then print, download or schedule it."
      actions={
        <>
          <Button asChild variant="outline-primary" size="lg" shape="pill">
            <Link to="/reports/certificates">
              <FileBadge aria-hidden /> Certificates & Letters
            </Link>
          </Button>
          <Button asChild size="lg" shape="pill">
            <Link to="/reports/builder">
              <Plus aria-hidden /> Create Custom Report
            </Link>
          </Button>
        </>
      }
    >
      {/* Figures */}
      <div className="grid grid-cols-2 gap-grid lg:grid-cols-4">
        {library.isPending ? (
          [0, 1, 2, 3].map((i) => <KpiCardSkeleton key={i} />)
        ) : (
          <>
            <KpiCard highlighted label="Reports Available" value={allowed.length} valueCaption={`Across ${areas} areas of the school`} />
            <KpiCard label="Favorites" value={favorites.length} valueCaption="Starred for quick access" />
            <KpiCard label="Run This Week" value={recent} valueCaption="Reports opened in the last 7 days" />
            <KpiCard label="Daily Reports" value={allowed.filter((r) => r.occasion === "daily").length} valueCaption="For the start of each school day" />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-grid 2xl:grid-cols-[minmax(0,1fr)_21rem]">
        <Card className="min-w-0 p-0">
          {/* Title + search */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-card pb-4 pt-card">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-fg">All Reports</h2>
              <p className="text-sm text-fg-muted">{library.isPending ? "Loading…" : `${formatCount(rows.length)} of ${formatCount(allowed.length)} reports`}</p>
            </div>
            <form role="search" onSubmit={submit} className="flex h-12 w-full items-center gap-2 rounded-pill border border-border bg-surface pl-4 pr-1 transition-shadow duration-fast focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15 sm:w-[30rem]">
              <Search className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden />
              <input
                type="search"
                aria-label="What do you need?"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  if (!e.target.value) setUrl({ q: "" });
                }}
                placeholder="What do you need? e.g. “mark ledger Class 10”"
                className="h-full min-w-0 flex-1 bg-transparent text-sm text-fg placeholder:text-fg-muted focus:outline-none"
              />
              <Button type="submit" variant="ai" size="sm" shape="pill" loading={Boolean(url.q) && ask.isFetching}>
                <Sparkles aria-hidden /> Find
              </Button>
            </form>
          </div>

          {/* Filters, or what the search understood */}
          <div className="space-y-3 px-card pt-4">
            {found ? (
              <SearchSummary result={found} reference={reference.data} filters={filters} onFilters={setFilters} onClear={() => search("")} />
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1 overflow-x-auto scrollbar-none">
                    <SegmentedControl<ReportOccasion | "all">
                      ariaLabel="When do you need it?"
                      variant="pills"
                      size="lg"
                      countStyle="badge"
                      className="w-max flex-nowrap"
                      value={occasion}
                      onChange={(v) => setUrl({ occasion: v, page: "1" })}
                      options={[
                        { value: "all", label: "All", count: inArea.length },
                        ...OCCASIONS.filter((o) => TABS.includes(o.value)).map((o) => ({ value: o.value, label: o.label, count: inArea.filter((r) => r.occasion === o.value).length })),
                      ]}
                    />
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <PremiumSelect size="pill" aria-label="Area" value={area} onChange={(v) => setUrl({ area: v, page: "1" })} options={AREAS.filter((a) => a.value === "all" || allowed.some((r) => r.area === a.value))} />
                    <SegmentedControl<"grid" | "list">
                      options={[
                        { value: "grid", label: "Grid view", icon: LayoutGrid },
                        { value: "list", label: "List view", icon: List },
                      ]}
                      value={view}
                      onChange={(v) => setUrl({ view: v })}
                      semantics="radio"
                      iconOnly
                      size="md"
                      variant="surface"
                      ariaLabel="View"
                      className="shrink-0"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-xs font-medium text-fg-muted">Try:</span>
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => search(s)}
                      className="rounded-pill border border-border bg-surface px-3 py-1 text-xs text-fg transition-colors duration-fast hover:border-ai/50 hover:bg-ai-soft/50 hover:text-ai focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="p-card pt-3">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={viewKey} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
                {library.isPending ? (
                  <DataTable caption="Reports" columns={[]} rows={[]} rowKey={() => ""} loading skeletonRows={8} />
                ) : found?.kind === "builder" ? (
                  <div className="flex flex-wrap items-center gap-4 rounded-tile border border-ai/20 bg-ai-soft/40 p-4">
                    <Wand2 className="h-6 w-6 text-ai" aria-hidden />
                    <p className="min-w-0 flex-1 text-sm text-fg">
                      We can build it for you: <span className="font-semibold">{found.spec.title}</span>
                    </p>
                    <Button asChild variant="ai" shape="pill">
                      <Link to={`/reports/builder?ask=${encodeURIComponent(found.query)}`}>Build it</Link>
                    </Button>
                  </div>
                ) : (
                  view === "grid" ? (
                    <ReportGrid rows={rows} filters={filters} onToggle={(id) => toggle.mutate(id)} page={page} onPage={(p) => setUrl({ page: String(p) })} />
                  ) : (
                    <ReportTable rows={rows} filters={filters} onToggle={(id) => toggle.mutate(id)} page={page} onPage={(p) => setUrl({ page: String(p) })} />
                  )
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </Card>

        <aside className="grid min-w-0 grid-cols-1 items-start gap-grid md:grid-cols-2 2xl:sticky 2xl:top-24 2xl:grid-cols-1">
          <FavoritesCard reports={favorites} />
          <CertificatesCard />
        </aside>
      </div>
    </ReportsPage>
  );
}
