import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bookmark, CalendarClock, ChevronDown, ChevronLeft, ChevronRight, Clock, Database, Download, FileSpreadsheet, FileText, FileX, Filter,
  Hash, MousePointerClick, Printer, RefreshCw, Share2, SlidersHorizontal, ZoomIn, ZoomOut, Eye, Lock,
} from "lucide-react";
import { toast } from "sonner";

import { AiBadge } from "@/components/ai/AiBits";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { formatValue, formatStamp } from "@/components/reports/meta";
import { SaveDialog, ScheduleDialog, ShareDialog } from "@/components/reports/ReportDialogs";
import { ReportPageSheet, ReportPrintSheet } from "@/components/reports/ReportDocument";
import { ReportsPage } from "@/components/reports/ReportsPage";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DateInput } from "@/components/ui/DateInput";
import { Drawer } from "@/components/ui/drawer";
import { Dropdown } from "@/components/ui/Dropdown";
import { EmptyState } from "@/components/ui/EmptyState";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { Skeleton } from "@/components/ui/skeleton";
import { ThresholdSlider } from "@/components/ui/ThresholdSlider";
import { useExportReport } from "@/hooks/reports/useExportReport";
import { useReportInfo, useReportReference, useRunReport, useSaveReport, useSaveSchedule, useShareReport } from "@/hooks/reports/useReports";
import { useSchoolDocumentProfile } from "@/hooks/useSchoolDocumentProfile";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useAuth } from "@/lib/auth";
import { fadeIn } from "@/lib/motion";
import { canAccess } from "@/lib/reports/access";
import { filtersFromParams, filtersToParams, optionsFor, resolveFilters } from "@/lib/reports/filters";
import { pagesOf } from "@/lib/reports/runner";
import type { FilterDef, FilterValues, ReportFormat, ReportInfo, ReportReference, ReportResult, ReportStat, SchoolDocumentProfile } from "@/types/reports";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/** The width a page is laid out at before it is scaled to fit. */
const PAGE_WIDTH = { portrait: 760, landscape: 980 } as const;
const ZOOM = { min: 0.6, max: 1.6, step: 0.15 } as const;

/** Secondary header buttons shrink to round icons below 2xl. */
const SQUEEZE = "max-2xl:w-11 max-2xl:gap-0 max-2xl:px-0";

function FilterFields({ defs, values, reference, onChange, stacked }: { defs: FilterDef[]; values: FilterValues; reference: ReportReference; onChange: (next: FilterValues) => void; stacked?: boolean }) {
  // A new class can invalidate the section or student, so the whole set is resolved again.
  const set = (key: string, value: string) => onChange(resolveFilters(defs, { ...values, [key]: value }, reference));
  return (
    <>
      {defs.map((def) => (
        <div key={def.key} className={stacked ? "w-full" : def.kind === "student" || def.kind === "exam" ? "w-full sm:w-64" : "w-full sm:w-44"}>
          {def.kind === "threshold" ? (
            <ThresholdSlider label={`${def.label} attendance`} value={Number(values[def.key])} min={def.min} max={def.max} step={def.step} format={(v) => `${v}%`} onChange={(v) => set(def.key, String(v))} />
          ) : (
            <FormField label={def.label}>
              {def.kind === "date" ? (
                <DateInput value={values[def.key]} max={reference.today[def.clock ?? "attendance"]} onChange={(e) => e.target.value && set(def.key, e.target.value)} />
              ) : (
                <PremiumSelect aria-label={def.label} value={values[def.key]} options={optionsFor(def, values, reference)} onChange={(v) => set(def.key, v)} />
              )}
            </FormField>
          )}
        </div>
      ))}
    </>
  );
}

const SUMMARY_COLS: Record<number, string> = { 1: "lg:grid-cols-1", 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5" };

function Summary({ stats }: { stats: ReportStat[] }) {
  // One row across the page, whatever the number of figures.
  return (
    <ul className={cn("grid grid-cols-2 gap-grid", stats.length >= 3 && "md:grid-cols-3", SUMMARY_COLS[Math.min(stats.length, 5)])}>
      {stats.map((s, i) => (
        <li key={s.label} className={cn(stats.length % 2 === 1 && i === stats.length - 1 && "col-span-2 md:col-span-1")}>
          <KpiCard
            highlighted={i === 0 && s.tone !== "danger"}
            tone={s.tone === "danger" ? "danger" : s.tone === "warning" ? "warning" : "default"}
            label={s.label}
            value={s.value}
            valueCaption={s.hint}
            link={s.to ? { to: s.to, label: `${s.label}: ${s.value}` } : undefined}
            wrapLabel
            className="h-full"
          />
        </li>
      ))}
    </ul>
  );
}

/** The A4 preview: scaled to the card's width, with zoom and pages. */
function Preview({ result, profile }: { result: ReportResult; profile: SchoolDocumentProfile }) {
  const navigate = useNavigate();
  // A profile is one page, whatever its number of lines.
  const pages = result.profile ? [result.rows] : pagesOf(result);
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(1);
  const frame = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);
  const width = PAGE_WIDTH[result.layout];
  const key = `${result.reportId}|${JSON.stringify(result.filters)}`;
  useEffect(() => setPage(0), [key]);
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const measure = () => setFit(Math.min(1, el.clientWidth / width));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [width]);
  const current = Math.min(page, pages.length - 1);
  return (
    <Card className="p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-card py-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-fg">Preview</h2>
          <p className="text-sm text-fg-muted">
            {result.profile ? `${result.profile.name} · ${result.profile.line}` : `A4 ${result.layout} · ${pages.length} ${pages.length === 1 ? "page" : "pages"} · ${formatNumber(result.rows.length)} ${result.rows.length === 1 ? "entry" : "entries"}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-pill border border-border bg-surface p-0.5">
            <IconButton icon={ZoomOut} size="sm" label="Zoom out" disabled={zoom <= ZOOM.min} onClick={() => setZoom((z) => Math.max(ZOOM.min, z - ZOOM.step))} />
            <button type="button" onClick={() => setZoom(1)} className="min-w-12 rounded-pill px-1 text-xs font-medium tabular text-fg-muted hover:text-fg" title="Reset zoom">
              {Math.round(zoom * 100)}%
            </button>
            <IconButton icon={ZoomIn} size="sm" label="Zoom in" disabled={zoom >= ZOOM.max} onClick={() => setZoom((z) => Math.min(ZOOM.max, z + ZOOM.step))} />
          </div>
          <div className="flex items-center rounded-pill border border-border bg-surface p-0.5">
            <IconButton icon={ChevronLeft} size="sm" label="Previous page" disabled={current === 0} onClick={() => setPage(current - 1)} />
            <span className="px-1.5 text-xs font-medium tabular text-fg" aria-live="polite">
              Page {current + 1} of {pages.length}
            </span>
            <IconButton icon={ChevronRight} size="sm" label="Next page" disabled={current >= pages.length - 1} onClick={() => setPage(current + 1)} />
          </div>
        </div>
      </div>
      {/* The page sits on a soft desk, like paper. */}
      <div className="rounded-b-card bg-surface-muted/70 p-3 sm:p-5">
        <div ref={frame} className="overflow-auto">
          <motion.div key={`${key}|${current}`} variants={fadeIn} initial="hidden" animate="show" className="mx-auto rounded-control bg-surface p-5 shadow-card ring-1 ring-border/60" style={{ width, zoom: fit * zoom }}>
            <ReportPageSheet result={result} profile={profile} page={current} pages={pages} onRowClick={(row) => row.to && navigate(row.to)} />
          </motion.div>
        </div>
      </div>
    </Card>
  );
}

function RunSkeleton() {
  return (
    <div className="space-y-grid">
      <div className="grid grid-cols-2 gap-grid lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <KpiCardSkeleton key={i} />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-grid xl:grid-cols-[minmax(0,1fr)_20rem] 2xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Skeleton className="h-[32rem] w-full rounded-card" />
        <Skeleton className="h-80 w-full rounded-card" />
      </div>
    </div>
  );
}

function Report({ info, reference }: { info: ReportInfo; reference: ReportReference }) {
  const [params, setParams] = useSearchParams();
  const filters = resolveFilters(info.filters, filtersFromParams(info.filters, params), reference);
  const [draft, setDraft] = useState(filters);
  const applied = JSON.stringify(filters);
  // Back, forward and shared links bring their own choices.
  useEffect(() => setDraft(JSON.parse(applied) as FilterValues), [applied]);

  const query = useRunReport(info.id, filters);
  const profile = useSchoolDocumentProfile();
  const { exportAs, printReports, printing, sheets, status } = useExportReport();
  const phone = useMediaQuery("(max-width: 767px)");
  const [sheet, setSheet] = useState(false);
  const [dialog, setDialog] = useState<"schedule" | "share" | "save" | null>(null);
  const schedule = useSaveSchedule();
  const share = useShareReport();
  const save = useSaveReport();
  const result = query.data ?? undefined;
  const changed = JSON.stringify(draft) !== applied;

  const announce = useRef(false);
  const show = (values: FilterValues) => {
    announce.current = true;
    setParams(filtersToParams(info.filters, values, reference), { replace: true });
    setSheet(false);
    if (JSON.stringify(values) === applied) void query.refetch();
  };
  // Say so when a requested run arrives, so the button visibly did something.
  const stamp = query.isFetching ? null : result?.generatedAt;
  useEffect(() => {
    if (!stamp || !announce.current || !result) return;
    announce.current = false;
    toast.success("Report updated", { description: result.profile ? `Showing ${result.profile.name} · ${result.profile.line}` : `${formatNumber(result.rows.length)} ${result.rows.length === 1 ? "entry" : "entries"}${result.filterLine ? ` · ${result.filterLine}` : ""}` });
  }, [stamp, result]);

  // A format chip in the library: run, then print or download straight away.
  const action = params.get("do");
  const ready = result && !query.isPlaceholderData && profile.data;
  const done = useRef(false);
  useEffect(() => {
    if (!action || !ready || done.current) return;
    done.current = true;
    setParams((p) => {
      const next = new URLSearchParams(p);
      next.delete("do");
      return next;
    }, { replace: true });
    if (action === "print") printReports([result]);
    else if (action === "pdf" || action === "excel" || action === "csv") void exportAs(result, action);
  }, [action, ready, result, setParams, printReports, exportAs]);

  const fields = <FilterFields defs={info.filters} values={draft} reference={reference} onChange={setDraft} stacked />;
  const running = query.isFetching && !query.isPending;

  return (
    <ReportsPage
      crumbs={[{ label: "Reports Library", to: "/reports/library" }, { label: info.name }]}
      title={info.name}
      description={info.description}
      actions={
        <>
          {info.custom ? (
            <Button permission="reports.create" asChild variant="outline-primary" size="lg" shape="pill" className={SQUEEZE} title="Edit">
              <Link to={`/reports/builder/${info.id.replace(/^custom-/, "")}`}>
                <SlidersHorizontal aria-hidden /> <span className="max-2xl:sr-only">Edit</span>
              </Link>
            </Button>
          ) : (
            <Button permission="reports.create" variant="outline-primary" size="lg" shape="pill" className={SQUEEZE} title="Save" onClick={() => setDialog("save")}>
              <Bookmark aria-hidden /> <span className="max-2xl:sr-only">Save</span>
            </Button>
          )}
          <Button permission="reports.create" variant="outline-primary" size="lg" shape="pill" className={SQUEEZE} title="Schedule" onClick={() => setDialog("schedule")}>
            <CalendarClock aria-hidden /> <span className="max-2xl:sr-only">Schedule</span>
          </Button>
          <Button permission="reports.export" variant="outline-primary" size="lg" shape="pill" className={SQUEEZE} title="Share" onClick={() => setDialog("share")}>
            <Share2 aria-hidden /> <span className="max-2xl:sr-only">Share</span>
          </Button>
          <Button permission="reports.export" variant="outline-primary" size="lg" shape="pill" className={SQUEEZE} title="Print" disabled={!result || !profile.data} onClick={() => result && printReports([result])}>
            <Printer aria-hidden /> <span className="max-2xl:sr-only">Print</span>
          </Button>
          <Dropdown<ReportFormat>
            onSelect={(format) => result && void exportAs(result, format)}
            items={[
              { value: "pdf", label: `PDF · A4 ${info.layout}`, icon: FileText },
              { value: "excel", label: "Excel (.xlsx)", icon: FileSpreadsheet },
              { value: "csv", label: "CSV", icon: FileText },
            ]}
            trigger={
              <Button permission="reports.export" size="lg" shape="pill" disabled={!result || !profile.data} loading={status === "working"} success={status === "done"}>
                {status === "idle" && <Download aria-hidden />} Download <ChevronDown aria-hidden />
              </Button>
            }
          />
        </>
      }
    >
      <AsyncContent query={query} skeleton={<RunSkeleton />} empty={{ title: "That report couldn't be prepared", icon: FileX }}>
        {(data) => (
          <div className="space-y-grid">
            {data.summary.length > 0 && <Summary stats={data.summary} />}
            <div className="grid grid-cols-1 items-start gap-grid xl:grid-cols-[minmax(0,1fr)_20rem] 2xl:grid-cols-[minmax(0,1fr)_22rem]">
              {/* Options first on small screens, beside the report on wide ones. */}
              <aside className="space-y-grid xl:sticky xl:top-24 xl:order-last">
                {info.filters.length > 0 && (
                  <Card className="relative z-10 p-0">
                    <div className="flex items-center justify-between gap-2 border-b border-border/70 px-card py-4">
                      <div>
                        <h2 className="text-base font-semibold text-fg">Report options</h2>
                        <p className="text-xs text-fg-muted">Choose, then show the report.</p>
                      </div>
                      <SlidersHorizontal className="h-4 w-4 text-fg-muted" aria-hidden />
                    </div>
                    <div className="space-y-4 p-card">
                      {phone ? (
                        <Button variant="outline" shape="pill" className="w-full" onClick={() => setSheet(true)}>
                          <SlidersHorizontal aria-hidden /> Change filters
                        </Button>
                      ) : (
                        fields
                      )}
                      <AnimatePresence initial={false}>
                        {changed && !phone && (
                          <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden rounded-control bg-warning-soft px-3 py-2 text-xs font-medium text-warning" role="status">
                            Changes not applied yet.
                          </motion.p>
                        )}
                      </AnimatePresence>
                      {!phone && (
                        <Button size="lg" shape="pill" className="w-full" onClick={() => show(draft)} loading={running}>
                          {changed ? <Eye aria-hidden /> : <RefreshCw aria-hidden />} {changed ? "Show Report" : "Refresh Report"}
                        </Button>
                      )}
                    </div>
                  </Card>
                )}
                <Details result={data} />
                {!data.profile && data.rows.some((r) => r.to) && (
                  <p className="flex items-start gap-2.5 px-1 text-xs leading-relaxed text-fg-muted">
                    <MousePointerClick className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /> Choose any line to open the record behind it.
                  </p>
                )}
                {data.insight && (
                  <Card variant="ai" className="space-y-2 p-card">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-semibold text-fg">Summary</h2>
                      <AiBadge />
                    </div>
                    <p className="text-sm text-fg">{data.insight}</p>
                    <p className="text-xs text-fg-muted">Explains the figures. It does not change any record.</p>
                  </Card>
                )}
              </aside>

              <div className={cn("min-w-0 space-y-grid transition-opacity duration-normal", running && "opacity-60")}>
                {data.chart && (
                  <Card title={data.chart.title} className="overflow-hidden">
                    <ColumnChart title={data.chart.title} data={data.chart.points} formatValue={(v) => formatValue(v, data.chart!.unit, true)} valueLabels={data.chart.points.length <= 14} defaultActive={-1} height={160} max={data.chart.unit === "percent" ? 100 : undefined} />
                  </Card>
                )}
                {data.rows.length === 0 ? (
                  <Card className="p-card">
                    <EmptyState icon={FileX} title="No records for these choices" description={`${data.filterLine || data.title} has nothing to show. Try another date or class.`} />
                  </Card>
                ) : profile.data ? (
                  <Preview result={data} profile={profile.data} />
                ) : (
                  <Skeleton className="h-96 w-full rounded-card" />
                )}
              </div>
            </div>
          </div>
        )}
      </AsyncContent>

      <Drawer
        open={sheet}
        onOpenChange={setSheet}
        side="bottom"
        title="Filters"
        footer={
          <Button className="w-full" shape="pill" onClick={() => show(draft)}>
            Show Report
          </Button>
        }
      >
        {/* Room for an open dropdown below the last field. */}
        <div className="space-y-3 p-4 pb-48">{fields}</div>
      </Drawer>

      {dialog === "schedule" && (
        <ScheduleDialog
          reportId={info.id}
          reportName={info.name}
          filters={filters}
          pending={schedule.isPending}
          onClose={() => setDialog(null)}
          onSave={(input) =>
            schedule.mutate(input, {
              onSuccess: (saved) => {
                toast.success("Scheduled.", { description: saved ? `${saved.name} · ${saved.scheduleLabel}` : undefined });
                setDialog(null);
              },
            })
          }
        />
      )}
      {dialog === "share" && (
        <ShareDialog
          reportName={info.name}
          pending={share.isPending}
          onClose={() => setDialog(null)}
          onShare={(sharedWith) =>
            share.mutate(
              { name: info.name, reportId: info.id, filters, sharedWith },
              {
                onSuccess: () => {
                  toast.success(`Shared with ${sharedWith.join(", ")}.`);
                  setDialog(null);
                },
              },
            )
          }
        />
      )}
      {dialog === "save" && (
        <SaveDialog
          suggested={result?.filterLine ? `${info.name} · ${result.filterLine}` : info.name}
          pending={save.isPending}
          onClose={() => setDialog(null)}
          onSave={(name) =>
            save.mutate(
              { name, reportId: info.id, filters, spec: null },
              {
                onSuccess: () => {
                  toast.success("Saved to My Reports.");
                  setDialog(null);
                },
              },
            )
          }
        />
      )}
      {printing && profile.data && sheets.length > 0 && <ReportPrintSheet results={sheets} profile={profile.data} />}
    </ReportsPage>
  );
}

/** When it was made, what was chosen and where the figures come from. */
function Details({ result }: { result: ReportResult }) {
  const rows: { icon: typeof Clock; label: string; value: string }[] = [
    ...(result.profile ? [] : [{ icon: Hash, label: "Entries", value: formatNumber(result.rows.length) }]),
    ...(result.filterLine ? [{ icon: Filter, label: "Showing", value: result.filterLine }] : []),
    { icon: Clock, label: "Generated", value: formatStamp(result.generatedAt) },
    { icon: Database, label: "Source", value: result.source },
  ];
  return (
    <Card className="p-0">
      <h2 className="border-b border-border/70 px-card py-4 text-base font-semibold text-fg">Report details</h2>
      <dl className="divide-y divide-border/60 px-card">
        {rows.map((r) => (
          <div key={r.label} className="flex items-start gap-3 py-3">
            <r.icon className="mt-0.5 h-4 w-4 shrink-0 text-fg-muted" aria-hidden />
            <dt className="w-20 shrink-0 text-xs text-fg-muted">{r.label}</dt>
            <dd className="min-w-0 flex-1 text-xs font-medium text-fg">{r.value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

/** /reports/run/:reportId: one page for every report; the choices live in the address bar. */
export function RunReportPage() {
  const { reportId = "" } = useParams();
  const { hasPermission } = useAuth();
  const info = useReportInfo(reportId);
  const reference = useReportReference();
  const loading = info.isPending || reference.isPending;

  if (!loading && info.data && reference.data && canAccess(info.data, hasPermission)) return <Report key={info.data.id} info={info.data} reference={reference.data} />;

  const denied = info.data && !canAccess(info.data, hasPermission);
  return (
    <ReportsPage crumbs={[{ label: "Reports Library", to: "/reports/library" }, { label: "Report" }]} title="Report">
      {loading ? (
        <RunSkeleton />
      ) : (
        <Card className="p-card">
          <EmptyState
            icon={denied ? Lock : FileX}
            title={denied ? "You can't open this report" : info.isError || reference.isError ? "Couldn't load the report" : "That report doesn't exist"}
            description={denied ? "Ask the principal if you need it." : undefined}
            action={
              info.isError || reference.isError ? (
                <Button shape="pill" onClick={() => void Promise.all([info.refetch(), reference.refetch()])}>
                  Try again
                </Button>
              ) : (
                <Button asChild shape="pill">
                  <Link to="/reports/library">Open the Reports Library</Link>
                </Button>
              )
            }
          />
        </Card>
      )}
    </ReportsPage>
  );
}
