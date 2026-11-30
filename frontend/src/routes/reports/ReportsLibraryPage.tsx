import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { FileBadge, Plus, Search, SearchX, Sparkles, Wand2, X } from "lucide-react";

import { OCCASIONS } from "@/components/reports/meta";
import { CertificatesShortcut, FavoritesCard, ReportCardSkeleton, ReportCardTile } from "@/components/reports/LibraryWidgets";
import { ReportsPage } from "@/components/reports/ReportsPage";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { useAskResult, useLibrary, useReportReference, useToggleFavorite } from "@/hooks/reports/useReports";
import { useUrlState } from "@/hooks/useUrlState";
import { useAuth } from "@/lib/auth";
import { optionsFor } from "@/lib/reports/filters";
import { canAccess } from "@/lib/reports/access";
import type { AskResult, FilterValues, LibraryData, ReportArea, ReportOccasion, ReportReference } from "@/types/reports";

const AREAS: { value: ReportArea | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "students", label: "Students" },
  { value: "attendance", label: "Attendance" },
  { value: "exams", label: "Exams" },
  { value: "fees", label: "Fees" },
  { value: "staff", label: "Staff" },
  { value: "official", label: "Official" },
];

const SUGGESTIONS = ["Absent today", "Fee day book", "Mark ledger", "Class list with contacts", "Attendance register"];

const GRID = "grid gap-grid sm:grid-cols-2 2xl:grid-cols-3";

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
    <div className="flex flex-wrap items-center gap-2" aria-live="polite">
      <p className="text-sm font-medium text-fg">
        {result.kind === "reports" ? "Showing reports for:" : result.kind === "builder" ? "No ready report fits:" : "Nothing found for:"} “{result.query}”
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
      <Button variant="ghost" size="sm" shape="pill" onClick={onClear}>
        Clear search
      </Button>
    </div>
  );
}

/** /reports/library: every report, by when it is needed. */
export function ReportsLibraryPage() {
  const [url, setUrl] = useUrlState({ occasion: "daily", area: "all", q: "" });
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

  const occasion = OCCASIONS.some((o) => o.value === url.occasion) ? (url.occasion as ReportOccasion) : "daily";
  const area = AREAS.some((a) => a.value === url.area) ? (url.area as ReportArea | "all") : "all";
  const search = (q: string) => {
    setText(q);
    setUrl({ q: q.trim() });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    search(text);
  };

  // Reports this role can't open are left out everywhere, counts included.
  const allowed = useMemo(() => (library.data?.reports ?? []).filter((r) => canAccess(r, hasPermission)), [library.data, hasPermission]);
  const inArea = allowed.filter((r) => area === "all" || r.area === area);
  const visible = (data: LibraryData) => {
    const mine = data.reports.filter((r) => canAccess(r, hasPermission));
    if (found?.kind === "reports") return found.reportIds.map((id) => mine.find((r) => r.id === id)).filter((r) => r !== undefined);
    if (found) return [];
    return mine.filter((r) => r.occasion === occasion && (area === "all" || r.area === area));
  };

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
      <form role="search" onSubmit={submit} className="flex items-center gap-3 rounded-pill border border-border bg-surface px-5 py-2 shadow-card focus-within:ring-2 focus-within:ring-primary/60">
        <Search className="h-5 w-5 shrink-0 text-fg-muted" aria-hidden />
        <input
          type="search"
          aria-label="What do you need?"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (!e.target.value) setUrl({ q: "" });
          }}
          placeholder="What do you need? e.g. “mark ledger Class 10”, “students with fee dues”, “absent today”"
          className="h-10 min-w-0 flex-1 bg-transparent text-base text-fg placeholder:text-fg-muted focus:outline-none"
        />
        <Button type="submit" variant="ai" size="sm" shape="pill" loading={Boolean(url.q) && ask.isFetching}>
          <Sparkles aria-hidden /> Find
        </Button>
      </form>
      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <Button key={s} variant="outline" size="sm" shape="pill" onClick={() => search(s)}>
            {s}
          </Button>
        ))}
      </div>

      <div className="grid grid-cols-1 items-start gap-grid xl:grid-cols-main-aside">
        <div className="min-w-0 space-y-grid">
          {found ? (
            <SearchSummary result={found} reference={reference.data} filters={filters} onFilters={setFilters} onClear={() => search("")} />
          ) : (
            <div className="space-y-3">
              <h2 className="text-title font-semibold text-fg">When do you need it?</h2>
              <div className="max-w-full overflow-x-auto pb-1">
                <SegmentedControl
                  ariaLabel="When do you need it?"
                  variant="pills"
                  value={occasion}
                  onChange={(v) => setUrl({ occasion: v })}
                  options={OCCASIONS.map((o) => ({ value: o.value, label: o.label, icon: o.icon, count: inArea.filter((r) => r.occasion === o.value).length }))}
                />
              </div>
              <div className="max-w-full overflow-x-auto pb-1">
                <SegmentedControl ariaLabel="Area" variant="pills" size="sm" value={area} onChange={(v) => setUrl({ area: v })} options={AREAS.filter((a) => a.value === "all" || allowed.some((r) => r.area === a.value))} />
              </div>
            </div>
          )}

          <AsyncContent
            query={library}
            skeleton={
              <div className={GRID}>
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <ReportCardSkeleton key={i} />
                ))}
              </div>
            }
          >
            {(data) => {
              const reports = visible(data);
              if (found?.kind === "builder") {
                return (
                  <Card variant="ai" className="flex flex-wrap items-center gap-4 p-card">
                    <Wand2 className="h-6 w-6 text-ai" aria-hidden />
                    <p className="min-w-0 flex-1 text-sm text-fg">
                      We can build it for you: <span className="font-semibold">{found.spec.title}</span>
                    </p>
                    <Button asChild variant="ai" shape="pill">
                      <Link to={`/reports/builder?ask=${encodeURIComponent(found.query)}`}>Build it</Link>
                    </Button>
                  </Card>
                );
              }
              if (!reports.length) {
                return (
                  <Card className="p-card">
                    <EmptyState icon={SearchX} title="No report matches" description="Try other words, or choose another time or area." />
                  </Card>
                );
              }
              return (
                <Stagger key={found ? found.query : `${occasion}-${area}`} className={GRID}>
                  {reports.map((r) => (
                    <StaggerItem key={r.id}>
                      <ReportCardTile report={r} filters={filters} onToggleFavorite={(id) => toggle.mutate(id)} />
                    </StaggerItem>
                  ))}
                </Stagger>
              );
            }}
          </AsyncContent>
        </div>
        <aside className="min-w-0 space-y-grid">
          <FavoritesCard reports={allowed.filter((r) => r.favorite)} onToggleFavorite={(id) => toggle.mutate(id)} />
          <CertificatesShortcut />
        </aside>
      </div>
    </ReportsPage>
  );
}
