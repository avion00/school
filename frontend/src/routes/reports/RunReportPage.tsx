import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  AlertCircle, ArrowRight, Bookmark, CalendarClock, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText, FileX,
  Hash, Printer, Share2, SlidersHorizontal, Star, Users, ZoomIn, ZoomOut, Eye, Lock, type LucideIcon,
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
import { IconTile } from "@/components/ui/IconTile";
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

/** The width a page is laid out at before it is scaled to fit. */
const PAGE_WIDTH = { portrait: 760, landscape: 980 } as const;
const ZOOM = { min: 0.6, max: 1.6, step: 0.15 } as const;

const STAT_ICON: LucideIcon[] = [Users, CheckCircle2, Hash, Star, AlertCircle];

function FilterFields({ defs, values, reference, onChange }: { defs: FilterDef[]; values: FilterValues; reference: ReportReference; onChange: (next: FilterValues) => void }) {
  // A new class can invalidate the section or student, so the whole set is resolved again.
  const set = (key: string, value: string) => onChange(resolveFilters(defs, { ...values, [key]: value }, reference));
  return (
    <>
      {defs.map((def) => (
        <div key={def.key} className={def.kind === "student" || def.kind === "exam" ? "w-full sm:w-64" : "w-full sm:w-44"}>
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

function Summary({ stats }: { stats: ReportStat[] }) {
  return (
    <ul className="grid grid-cols-2 gap-grid md:grid-cols-3 2xl:grid-cols-5">
      {stats.map((s, i) => (
        <li key={s.label}>
          <KpiCard
            iconStyle="tile"
            icon={STAT_ICON[i % STAT_ICON.length]}
            iconTone={s.tone}
            tone={s.tone === "danger" ? "danger" : "default"}
            label={s.label}
            value={s.value}
            valueSize="md"
            valueCaption={s.hint}
            link={s.to ? { to: s.to, label: `${s.label}: ${s.value}` } : undefined}
            wrapLabel
          />
        </li>
      ))}
    </ul>
  );
}

/** The A4 preview: scaled to the card's width, with zoom and pages. */
function Preview({ result, profile }: { result: ReportResult; profile: SchoolDocumentProfile }) {
  const navigate = useNavigate();
  const pages = pagesOf(result);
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
    <Card title="Preview" icon={Eye} iconStyle="tile">
      <div ref={frame} className="overflow-auto rounded-tile border border-border bg-surface">
        <motion.div key={`${key}|${current}`} variants={fadeIn} initial="hidden" animate="show" className="p-5" style={{ width, zoom: fit * zoom }}>
          <ReportPageSheet result={result} profile={profile} page={current} pages={pages} onRowClick={(row) => row.to && navigate(row.to)} />
        </motion.div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <IconButton icon={ZoomOut} size="sm" variant="outline" label="Zoom out" disabled={zoom <= ZOOM.min} onClick={() => setZoom((z) => Math.max(ZOOM.min, z - ZOOM.step))} />
        <IconButton icon={ZoomIn} size="sm" variant="outline" label="Zoom in" disabled={zoom >= ZOOM.max} onClick={() => setZoom((z) => Math.min(ZOOM.max, z + ZOOM.step))} />
        <div className="flex items-center gap-1 rounded-pill border border-border px-1">
          <IconButton icon={ChevronLeft} size="sm" label="Previous page" disabled={current === 0} onClick={() => setPage(current - 1)} />
          <span className="px-1 text-sm tabular text-fg" aria-live="polite">
            Page {current + 1} of {pages.length}
          </span>
          <IconButton icon={ChevronRight} size="sm" label="Next page" disabled={current >= pages.length - 1} onClick={() => setPage(current + 1)} />
        </div>
      </div>
    </Card>
  );
}

function RunSkeleton() {
  return (
    <div className="space-y-grid">
      <div className="grid grid-cols-2 gap-grid md:grid-cols-3 2xl:grid-cols-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <KpiCardSkeleton key={i} tile />
        ))}
      </div>
      <Card className="space-y-3 p-card">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-96 w-full rounded-tile" />
      </Card>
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

  const show = (values: FilterValues) => {
    setParams(filtersToParams(info.filters, values, reference), { replace: true });
    setSheet(false);
    if (JSON.stringify(values) === applied) void query.refetch();
  };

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

  const fields = <FilterFields defs={info.filters} values={draft} reference={reference} onChange={setDraft} />;

  return (
    <ReportsPage
      crumbs={[{ label: "Reports Library", to: "/reports/library" }, { label: info.name }]}
      title={info.name}
      description={info.description}
      actions={
        <>
          {info.custom ? (
            <Button permission="reports.create" asChild variant="outline-primary" shape="pill">
              <Link to={`/reports/builder/${info.id.replace(/^custom-/, "")}`}>
                <SlidersHorizontal aria-hidden /> Edit
              </Link>
            </Button>
          ) : (
            <Button permission="reports.create" variant="outline-primary" shape="pill" onClick={() => setDialog("save")}>
              <Bookmark aria-hidden /> Save
            </Button>
          )}
          <Button permission="reports.create" variant="outline-primary" shape="pill" onClick={() => setDialog("schedule")}>
            <CalendarClock aria-hidden /> Schedule
          </Button>
          <Button permission="reports.export" variant="outline-primary" shape="pill" onClick={() => setDialog("share")}>
            <Share2 aria-hidden /> Share
          </Button>
          <Button permission="reports.export" variant="outline-primary" shape="pill" disabled={!result || !profile.data} onClick={() => result && printReports([result])}>
            <Printer aria-hidden /> Print
          </Button>
          <Dropdown<ReportFormat>
            onSelect={(format) => result && void exportAs(result, format)}
            items={[
              { value: "pdf", label: `PDF · A4 ${info.layout}`, icon: FileText },
              { value: "excel", label: "Excel (.xlsx)", icon: FileSpreadsheet },
              { value: "csv", label: "CSV", icon: FileText },
            ]}
            trigger={
              <Button permission="reports.export" shape="pill" disabled={!result || !profile.data} loading={status === "working"} success={status === "done"}>
                {status === "idle" && <Download aria-hidden />} Download <ChevronDown aria-hidden />
              </Button>
            }
          />
        </>
      }
    >
      {info.filters.length > 0 && (
        <Card className="relative z-10 space-y-2 p-card">
          {phone ? (
            <Button variant="outline" shape="pill" onClick={() => setSheet(true)}>
              <SlidersHorizontal aria-hidden /> Filters
            </Button>
          ) : (
            <div className="flex flex-wrap items-end gap-4">
              {fields}
              <Button size="lg" shape="pill" className="ml-auto" onClick={() => show(draft)} loading={query.isFetching && !query.isPending}>
                Show Report
              </Button>
            </div>
          )}
          {changed && !phone && <p className="text-xs text-warning">Choose “Show Report” to apply your changes.</p>}
          {result && <TrustLine result={result} />}
        </Card>
      )}
      {!info.filters.length && result && <TrustLine result={result} />}

      <AsyncContent query={query} skeleton={<RunSkeleton />} empty={{ title: "That report couldn't be prepared", icon: FileX }}>
        {(data) => (
          <div className="space-y-grid">
            {data.summary.length > 0 && <Summary stats={data.summary} />}
            {data.chart && (
              <Card title={data.chart.title} className="overflow-hidden">
                <ColumnChart title={data.chart.title} data={data.chart.points} formatValue={(v) => formatValue(v, data.chart!.unit, true)} valueLabels={data.chart.points.length <= 14} defaultActive={-1} height={160} max={data.chart.unit === "percent" ? 100 : undefined} />
              </Card>
            )}
            {data.rows.length === 0 ? (
              <Card className="p-card">
                <EmptyState icon={FileX} title="No records for these choices" description={`${data.filterLine || data.title} has nothing to show. Try another date or class.`} />
              </Card>
            ) : (
              <div className="grid grid-cols-1 items-start gap-grid xl:grid-cols-main-rail">
                <div className="min-w-0">{profile.data ? <Preview result={data} profile={profile.data} /> : <Skeleton className="h-96 w-full rounded-card" />}</div>
                <aside className="space-y-grid">
                  {data.rows.some((r) => r.to) && (
                    <Card className="flex items-center gap-3 p-card">
                      <IconTile icon={ArrowRight} />
                      <p className="text-sm text-fg">Choose any line to open the record behind it.</p>
                    </Card>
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
              </div>
            )}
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
function TrustLine({ result }: { result: ReportResult }) {
  return (
    <p className="text-xs text-fg-muted">
      Generated {formatStamp(result.generatedAt)} · {formatNumber(result.rows.length)} {result.rows.length === 1 ? "entry" : "entries"}
      {result.filterLine && ` · ${result.filterLine}`} · From: {result.source}
    </p>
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
