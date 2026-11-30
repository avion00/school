import { useEffect, useState } from "react";
import { ArrowRight, CalendarDays, CalendarRange, CheckCircle2, ChevronDown, CloudRain, Download, Gift, Pencil, Plus, Send, Settings2, Siren, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { CommPage } from "@/components/communication/CommPage";
import { HolidayDialog, ImportHolidaysDialog } from "@/components/communication/holidays/HolidayDialogs";
import { HOLIDAY_TYPE, fmtCount, inDays, longDate, shortDate } from "@/components/communication/meta";
import { RingChart } from "@/components/charts/RingChart";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card, CardMenu } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, TableSkeleton, type DataTableColumn } from "@/components/ui/DataTable";
import { DateInput } from "@/components/ui/DateInput";
import { Dropdown } from "@/components/ui/Dropdown";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ListSkeleton } from "@/components/ui/ListItem";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { useCloseSchool, useCommNow, useDeleteHoliday, useHolidayEffects, useHolidayKpis, useHolidayList, useHolidayYear, useNotifyHoliday } from "@/hooks/communication/useCommunication";
import { useUrlState } from "@/hooks/useUrlState";
import { addDays } from "@/lib/communication/time";
import { cn } from "@/lib/utils";
import type { AcademicYear, DayKind, HolidayRow } from "@/services/holidayService";
import type { ClosureReason } from "@/types/communication";
import { currentYear, followingYear, nextYear } from "@/lib/settings/academicYear";
import { useSetting } from "@/hooks/settings/useSettings";

/** Communication › Holidays: add a holiday once; timetable, attendance, fees and exams follow. */
export function HolidaysPage() {
  // The current academic year and the next one, from Settings › Academic Year.
  const saved = useSetting("academic.years");
  const current = currentYear(saved);
  const next = nextYear(saved) ?? (current ? followingYear(current) : null);
  const YEARS: AcademicYear[] = [current?.name, next?.name].filter((n): n is string => !!n);
  const [url, setUrl] = useUrlState({ year: "", add: "", all: "" });
  const year: AcademicYear = YEARS.includes(url.year) ? url.year : (YEARS[0] ?? "");
  const [editing, setEditing] = useState<HolidayRow | null | "new">(url.add ? "new" : null);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (url.add) setUrl({ add: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <CommPage
      crumbs={[{ label: "Holidays" }]}
      title="Holidays"
      description="Add a holiday once — timetable, attendance and fee dates update automatically."
      actions={
        <>
          <Dropdown
            label="Academic year"
            value={year}
            onSelect={(v) => setUrl({ year: v })}
            items={YEARS.map((y) => ({ value: y, label: y }))}
            trigger={
              <Button variant="outline" shape="pill" size="lg">
                {year}
                <ChevronDown aria-hidden />
              </Button>
            }
          />
          <Button permission="communication.edit" variant="outline-primary" shape="pill" size="lg" onClick={() => setImporting(true)}>
            <Download aria-hidden />
            Import Government List
          </Button>
          <Button permission="communication.edit" shape="pill" size="lg" onClick={() => setEditing("new")}>
            <Plus aria-hidden />
            Add Holiday
          </Button>
        </>
      }
    >
      <Stagger className="space-y-grid">
        <StaggerItem>
          <HolidayKpis year={year} />
        </StaggerItem>
        <div className="grid gap-grid xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <StaggerItem>
            <HolidayListCard year={year} showAll={url.all === "1"} onToggleAll={() => setUrl({ all: url.all ? "" : "1" })} onEdit={(h) => setEditing(h)} />
          </StaggerItem>
          <StaggerItem>
            <YearViewCard year={year} />
          </StaggerItem>
        </div>
        <div className="grid gap-grid xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <StaggerItem>
            <AutoUpdatesCard year={year} />
          </StaggerItem>
          <StaggerItem>
            <ClosureCard />
          </StaggerItem>
        </div>
      </Stagger>
      <HolidayDialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} holiday={editing === "new" ? null : editing} />
      <ImportHolidaysDialog open={importing} onOpenChange={setImporting} />
    </CommPage>
  );
}

/* ── KPIs ─────────────────────────────────────────────────────────────── */

function HolidayKpis({ year }: { year: AcademicYear }) {
  const query = useHolidayKpis(year);
  return (
    <AsyncContent
      query={query}
      skeleton={
        <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <KpiCardSkeleton key={i} />
          ))}
        </div>
      }
    >
      {(k) => {
        const pct = Math.round((k.workingDays / Math.max(1, k.totalWorkingDays)) * 100);
        return (
          <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard highlighted icon={CalendarDays} label="Total Holidays" value={k.totalDays} format={(n) => `${n} days`} footer={<p className="text-body text-primary-foreground/90">Weekdays off this year, breaks included</p>} />
            <KpiCard
              icon={CalendarRange}
              label="Working Days"
              body={
                <div className="mt-card-body flex flex-wrap items-center gap-4">
                  <RingChart value={pct} label={`${k.workingDays} of ${k.totalWorkingDays} school days done`} size="lg" thickness={8} showValue format={() => String(k.workingDays)} />
                  <div className="text-sm">
                    <p className="font-medium text-fg">
                      of {fmtCount(k.totalWorkingDays)} this year
                    </p>
                    <StatusChip tone="success" className="mt-1.5">
                      ▲ {k.workingDelta} more than last year
                    </StatusChip>
                  </div>
                </div>
              }
            />
            <KpiCard
              icon={Gift}
              label="Next Holiday"
              valueSize="lg"
              value={k.next?.name ?? "None planned"}
              footer={k.next ? <p className="text-sm text-fg-muted">{shortDate(k.next.date)} · {inDays(k.next.daysLeft)}</p> : undefined}
            />
            <KpiCard icon={TriangleAlert} tone="warning" label="Unplanned Closures" value={k.closures} aside={<CloudRain className="h-10 w-10 text-info" aria-hidden />} footer={<p className="text-sm text-fg-muted">Weather, strikes and emergencies this year</p>} />
          </div>
        );
      }}
    </AsyncContent>
  );
}

/* ── List ─────────────────────────────────────────────────────────────── */

function HolidayListCard({ year, showAll, onToggleAll, onEdit }: { year: AcademicYear; showAll: boolean; onToggleAll: () => void; onEdit: (h: HolidayRow) => void }) {
  const query = useHolidayList(year);
  const now = useCommNow();
  const today = now.slice(0, 10);
  const remove = useDeleteHoliday();
  const notify = useNotifyHoliday();
  const columns: DataTableColumn<HolidayRow>[] = [
    {
      key: "date",
      header: "Date (AD / BS)",
      card: "title",
      sortValue: (h) => h.from,
      render: (h) => (
        <span className={cn("block", h.to < today && "text-fg-muted")}>
          <span className="block font-medium">{h.from === h.to ? longDate(h.from) : `${shortDate(h.from)} – ${shortDate(h.to)}`}</span>
          <span className="block text-xs text-fg-muted">{h.bsLabel}</span>
        </span>
      ),
    },
    {
      key: "name",
      header: "Name",
      render: (h) => (
        <span className="block">
          <span className="block font-medium">{h.name}</span>
          {h.appliesTo !== "all" && <span className="block text-xs text-fg-muted">{h.appliesTo === "staff" ? "Staff only" : "Students only"}</span>}
        </span>
      ),
    },
    { key: "type", header: "Type", render: (h) => <StatusChip tone={HOLIDAY_TYPE[h.type].tone}>{HOLIDAY_TYPE[h.type].label}</StatusChip> },
    { key: "days", header: "Days", align: "right", sortValue: (h) => h.days, render: (h) => <span className="tabular">{h.days} day{h.days === 1 ? "" : "s"}</span> },
    {
      key: "notified",
      header: "Notified",
      align: "center",
      render: (h) =>
        h.notified ? (
          <CheckCircle2 className="mx-auto h-5 w-5 text-success" aria-label="Notified" />
        ) : h.to < today || h.id.includes("@") ? (
          <span className="text-xs text-fg-muted">—</span>
        ) : (
          <Button permission="communication.create" size="xs" shape="pill" variant="outline-primary" loading={notify.isPending && notify.variables === h.id} onClick={() => notify.mutate(h.id, { onSuccess: () => toast.success(`Everyone notified about ${h.name}.`) })}>
            <Send aria-hidden />
            Notify
          </Button>
        ),
    },
  ];
  return (
    <Card
      title="Holiday List"
      icon={CalendarDays}
      className="h-full"
      actions={
        <Button variant="link" size="sm" onClick={onToggleAll}>
          {showAll ? "Upcoming only" : "View All"} <ArrowRight aria-hidden />
        </Button>
      }
    >
      <AsyncContent query={query} compact skeleton={<TableSkeleton rows={6} columns={5} />} empty={{ title: "No holidays yet", icon: CalendarDays }}>
        {(rows) => {
          const list = showAll ? rows : rows.filter((h) => h.to >= today).slice(0, 8);
          return (
            <DataTable
              empty={{ title: "No holidays this year", description: "Add a holiday so timetables and attendance skip it." }} caption={`Holidays ${year}`}
              columns={columns}
              rows={list}
              rowKey={(h) => h.id}
              density="compact"
              cardsOnPhone
              rowActions={(h) =>
                h.id.includes("@") ? null : (
                  <CardMenu
                    label={`Actions for ${h.name}`}
                    items={[
                      { label: "Edit", permission: "communication.edit" as const, icon: Pencil, onSelect: () => onEdit(h) },
                      { label: "Notify now", permission: "communication.create" as const, icon: Send, onSelect: () => notify.mutate(h.id, { onSuccess: () => toast.success(`Everyone notified about ${h.name}.`) }) },
                      { label: "Delete", permission: "communication.delete" as const, icon: Trash2, tone: "danger", onSelect: () => remove.mutate(h.id, { onSuccess: () => toast.success(`${h.name} removed. Dates updated.`) }) },
                    ]}
                  />
                )
              }
            />
          );
        }}
      </AsyncContent>
    </Card>
  );
}

/* ── Year view ────────────────────────────────────────────────────────── */

const KIND_CLASS: Record<DayKind, string> = {
  school: "bg-surface-muted",
  weekend: "bg-fg/10",
  holiday: "bg-success",
  break: "bg-hatch ring-1 ring-success/40",
  closure: "bg-warning",
  exam: "bg-evt-exams",
  event: "bg-evt-academic",
};
const KIND_LABEL: Record<DayKind, string> = { school: "School day", weekend: "Saturday", holiday: "Holiday", break: "School break", closure: "Closure", exam: "Exam", event: "Event" };

function YearViewCard({ year }: { year: AcademicYear }) {
  const query = useHolidayYear(year);
  return (
    <Card title="Year View" icon={CalendarRange} className="h-full">
      <AsyncContent query={query} compact skeleton={<Skeleton className="h-80 w-full rounded-tile" />}>
        {(months) => (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {months.map((m) => (
                <section key={m.name} aria-label={m.name} className={cn("rounded-tile border p-2", m.current ? "border-primary ring-1 ring-primary/40" : "border-border")}>
                  <p className="mb-1.5 text-xs font-semibold text-fg">{m.name}</p>
                  <div className="grid grid-cols-7 gap-[3px]">
                    {Array.from({ length: (new Date(`${m.start}T00:00:00`).getDay() + 6) % 7 }, (_, i) => (
                      <span key={`e${i}`} aria-hidden />
                    ))}
                    {m.days.map((d) => (
                      <span key={d.date} title={`${d.date}: ${d.label ?? KIND_LABEL[d.kind]}`} className={cn("aspect-square rounded-[3px]", KIND_CLASS[d.kind])}>
                        <span className="sr-only">
                          {d.date} {d.label ?? KIND_LABEL[d.kind]}
                        </span>
                      </span>
                    ))}
                  </div>
                </section>
              ))}
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5" aria-label="Legend">
              {(["holiday", "break", "closure", "exam", "event", "weekend"] as DayKind[]).map((k) => (
                <li key={k} className="flex items-center gap-1.5 text-xs text-fg-muted">
                  <span className={cn("h-3 w-3 rounded-[3px]", KIND_CLASS[k])} aria-hidden />
                  {KIND_LABEL[k]}
                </li>
              ))}
            </ul>
          </>
        )}
      </AsyncContent>
    </Card>
  );
}

/* ── What updates automatically ───────────────────────────────────────── */

function AutoUpdatesCard({ year }: { year: AcademicYear }) {
  const query = useHolidayEffects(year);
  return (
    <Card
      title="What updates automatically"
      icon={Settings2}
      className="h-full"
      actions={
        <StatusChip tone="success" size="md">
          <Settings2 className="h-3.5 w-3.5" aria-hidden />
          Auto
        </StatusChip>
      }
    >
      <AsyncContent query={query} compact skeleton={<ListSkeleton rows={5} trailing={false} />}>
        {(e) => (
          <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {[
              `Timetable skips holidays (${fmtCount(e.timetableDays)} days)`,
              "Attendance marks holiday, not absent",
              `Fee due dates move to next working day (${fmtCount(e.feeDatesMoved)} moved)`,
              e.examClashes ? `Exams avoid holidays (${e.examClashes} clash to check)` : "Exams avoid holidays (no clashes)",
              `Parents notified 7 days before (${e.notifyUpcoming} coming up)`,
            ].map((t) => (
              <li key={t} className="flex items-start gap-2.5 text-sm text-fg">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                {t}
              </li>
            ))}
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
}

/* ── Unplanned closure ────────────────────────────────────────────────── */

const REASONS: { value: ClosureReason; label: string }[] = [
  { value: "weather", label: "Weather" },
  { value: "strike", label: "Strike" },
  { value: "emergency", label: "Emergency" },
  { value: "other", label: "Other" },
];

function ClosureCard() {
  const now = useCommNow();
  const [date, setDate] = useState(() => addDays(now.slice(0, 10), 1));
  const [reason, setReason] = useState<ClosureReason>("weather");
  const [alert, setAlert] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const close = useCloseSchool();
  return (
    <Card title="Add Unplanned Closure" icon={TriangleAlert} className="h-full">
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-[16rem] flex-1 space-y-3">
          <DateInput aria-label="Closure date" value={date} min={now.slice(0, 10)} onChange={(e) => setDate(e.target.value)} />
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Reason">
            <span className="text-sm text-fg-muted">Reason:</span>
            {REASONS.map((r) => (
              <button
                key={r.value}
                type="button"
                role="radio"
                aria-checked={reason === r.value}
                onClick={() => setReason(r.value)}
                className={cn(
                  "h-8 rounded-pill border px-3 text-xs font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                  reason === r.value ? "border-info bg-info-soft text-info" : "border-border bg-surface text-fg hover:bg-surface-muted",
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2.5 text-sm text-fg">
            <Switch checked={alert} onCheckedChange={setAlert} aria-label="Send emergency alert" />
            Send emergency alert (SMS + Voice)
          </label>
        </div>
        <Button variant="danger" size="xl" shape="rounded" onClick={() => setConfirm(true)} disabled={!date}>
          <Siren aria-hidden />
          Close School
        </Button>
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        variant="danger"
        title={`Close school on ${date ? longDate(date) : "this day"}?`}
        description={alert ? "Everyone gets an emergency SMS and voice call now, even in quiet hours. Timetable, attendance and fee dates update." : "The day becomes a closure. Timetable, attendance and fee dates update; nobody is alerted."}
        confirmLabel="Close School"
        confirmText="CLOSE"
        loading={close.isPending}
        onConfirm={() =>
          close.mutate(
            { date, reason, sendAlert: alert },
            {
              onSuccess: (r) => {
                setConfirm(false);
                toast.success(`School closed on ${longDate(date)}.`, { description: alert ? `Alert sent to ${fmtCount(r.recipients)} people.` : undefined });
              },
            },
          )
        }
      />
    </Card>
  );
}
