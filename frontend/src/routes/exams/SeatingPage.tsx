import { useState } from "react";
import { BarChart3, Check, CheckCircle2, ChevronLeft, ChevronRight, CreditCard, DoorOpen, Grid3x3, Printer, Scale, Settings, Sparkles, UserRound, UsersRound, Wand2 } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { PillBarChart } from "@/components/charts/ColumnChart";
import { RingChart } from "@/components/charts/RingChart";
import { ExamPage } from "@/components/exams/ExamPage";
import { SchoolEmblem } from "@/components/exams/SchoolEmblem";
import { formatDay, formatRange, formatWeekday, weekdayName } from "@/components/exams/meta";
import { SeatMap } from "@/components/exams/SeatMap";
import { PrintSheet } from "@/components/print/PrintSheet";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Dropdown } from "@/components/ui/Dropdown";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/icon-button";
import { KpiCard } from "@/components/ui/KpiCard";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { StatusChip } from "@/components/ui/StatusChip";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useExamList, useExamReference } from "@/hooks/exams/useExams";
import { useAssignDuty, useConfirmSeating, useDutySuggestions, useRegenerateSeating, useSaveSeatingRules, useSeating, useSwapSeats } from "@/hooks/exams/useExamWorkflows";
import { usePrint } from "@/hooks/usePrint";
import { useUrlState } from "@/hooks/useUrlState";
import { formatTime } from "@/lib/attendance";
import { cn } from "@/lib/utils";
import { examService } from "@/services/examService";
import type { AdmitCard, DutyView, ExamRoom, SeatingView, SeatView } from "@/types/exam";
import { schoolName } from "@/services/branding";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't do that. Please try again.");
const shortName = (name: string) => name.replace(/^(Mr|Ms|Mrs|Dr)\.\s+/, "");
/** Exam days shown as pills at once. */
const DAY_WINDOW = 4;
const ROWS = "grid gap-grid min-[1360px]:grid-cols-[minmax(0,57fr)_minmax(0,43fr)]";

/** Exams › Seating & Invigilation (design image 6). */
export function SeatingPage() {
  const { examId = "" } = useParams();
  const [url, setUrl] = useUrlState({ date: "", room: "" });
  const q = useSeating(examId, url.date || undefined, url.room || undefined);
  if (q.isPending) return <PageSkeleton variant="detail" />;
  if (q.isError || !q.data)
    return (
      <Card className="p-card">
        <ErrorState onRetry={() => void q.refetch()} />
      </Card>
    );
  return <Seating view={q.data} onDate={(date) => setUrl({ date, room: "" })} onRoom={(room) => setUrl({ room })} />;
}

/** "Mon 8 Dec" pills, four at a time, with arrows to the rest. */
function DayPicker({ dates, value, onChange }: { dates: string[]; value: string; onChange: (d: string) => void }) {
  const at = Math.max(0, dates.indexOf(value));
  const [start, setStart] = useState(() => Math.floor(at / DAY_WINDOW) * DAY_WINDOW);
  const first = Math.min(start, Math.max(0, dates.length - DAY_WINDOW));
  return (
    <div role="group" aria-label="Exam day" className="flex items-center gap-1">
      {first > 0 && <IconButton icon={ChevronLeft} size="xs" variant="outline" label="Earlier exam days" onClick={() => setStart(Math.max(0, first - DAY_WINDOW))} />}
      {dates.slice(first, first + DAY_WINDOW).map((d) => (
        <Button key={d} size="sm" shape="pill" variant={d === value ? "default" : "outline"} aria-pressed={d === value} onClick={() => onChange(d)} className="px-2">
          {weekdayName(d)} {formatDay(d)}
        </Button>
      ))}
      {first + DAY_WINDOW < dates.length && <IconButton icon={ChevronRight} size="xs" variant="outline" label="Later exam days" onClick={() => setStart(first + DAY_WINDOW)} />}
    </div>
  );
}

function Seating({ view, onDate, onRoom }: { view: SeatingView; onDate: (d: string) => void; onRoom: (r: string) => void }) {
  const examId = view.exam.id;
  const navigate = useNavigate();
  const exams = useExamList({ tab: "terminal" });
  const swap = useSwapSeats();
  const regenerate = useRegenerateSeating();
  const confirm = useConfirmSeating();
  const saveRules = useSaveSeatingRules();
  const assign = useAssignDuty();
  const { printing, print } = usePrint();
  const [printKind, setPrintKind] = useState<"seats" | "admit" | null>(null);
  const [printData, setPrintData] = useState<{ rooms?: { room: ExamRoom; seats: SeatView[] }[]; cards?: AdmitCard[] }>({});
  const [admitOpen, setAdmitOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState<"confirm" | "regenerate" | null>(null);
  const [wave, setWave] = useState(0);

  const k = view.kpis;
  const phone = useMediaQuery("(max-width: 639px)");
  const seatedPct = k.writing ? Math.round((k.seated / k.writing) * 100) : 0;
  const printSeats = async () => {
    try {
      setPrintData({ rooms: await examService.getSeatPlans(examId, view.date) });
      setPrintKind("seats");
      print();
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  const runRegenerate = () =>
    regenerate.mutate(examId, {
      onSuccess: (r) => {
        setWave((w) => w + 1);
        setConfirmOpen(null);
        toast.success(`Seating regenerated: ${r?.seated ?? 0} seats, ${r?.duties ?? 0} rooms.`, { description: r?.open ? `${r.open} rooms still need an invigilator.` : "Every room has an invigilator." });
      },
      onError: (e) => toast.error(errorText(e)),
    });
  const pickInvigilator = (dutyId: string, teacherId: string) =>
    assign.mutate({ dutyId, teacherId }, { onSuccess: () => toast.success("Invigilator assigned — it's in their timetable."), onError: (e) => toast.error(errorText(e)) });

  const dutyColumns: DataTableColumn<DutyView>[] = [
    { key: "room", header: "Room", render: (d) => <span className="font-semibold tabular text-fg">{d.room.name.replace("Room ", "")}</span> },
    {
      key: "teacher",
      header: "Invigilator",
      render: (d) =>
        d.teacher ? (
          <span className="flex items-center gap-2.5">
            <PersonAvatar name={d.teacher.name} src={d.teacher.photoUrl} size="sm" />
            <span className="truncate text-fg">{shortName(d.teacher.name)}</span>
          </span>
        ) : (
          <span className="flex h-8 items-center text-fg-muted">Nobody</span>
        ),
    },
    { key: "subject", header: "Subject", hideOnMobile: true, render: (d) => <span className="text-fg">{d.teacher?.subject ?? "—"}</span> },
    {
      key: "status",
      header: "Status",
      render: (d) =>
        d.teacher ? (
          <StatusChip tone="success" className="min-w-20 justify-center">Assigned</StatusChip>
        ) : (
          <span className="flex flex-col items-start gap-1">
            <StatusChip tone="warning" className="min-w-20 justify-center">Unassigned</StatusChip>
            <Suggestions dutyId={d.id} room={d.room.name} onPick={(teacherId) => pickInvigilator(d.id, teacherId)} />
          </span>
        ),
    },
  ];

  const otherExams = (exams.data ?? []).filter((e) => e.exam.id !== examId && e.exam.status !== "draft");
  const planMenu = [
    { label: "Regenerate seating", icon: Wand2, onSelect: () => setConfirmOpen("regenerate") },
    ...otherExams.map((e) => ({ label: `Open ${e.exam.name} seating`, icon: Grid3x3, onSelect: () => navigate(`/exams/${e.exam.id}/seating`) })),
  ];
  const balanceMax = Math.max(1, ...view.balance.map((b) => b.duties));

  return (
    <ExamPage
      title="Seating & Invigilation"
      description="Rooms filled and invigilators assigned automatically — fair and clash-free."
      crumbs={[{ label: "Routine", to: `/exams/${examId}/routine` }, { label: "Seating" }]}
      actions={
        <>
          {view.dates.length > 0 && <DayPicker dates={view.dates} value={view.date} onChange={onDate} />}
          <div className="flex items-center rounded-pill border border-border bg-surface shadow-sm" role="group" aria-label="Print">
            <Button variant="ghost" shape="pill" size="md" className="px-3" onClick={() => void printSeats()} disabled={!view.rooms.length}>
              <Printer aria-hidden />
              Print Seat
            </Button>
            <span aria-hidden className="h-5 w-px bg-border" />
            <Button variant="ghost" shape="pill" size="md" className="px-3" onClick={() => setAdmitOpen(true)} disabled={!view.rooms.length}>
              <CreditCard aria-hidden />
              Admit Cards
            </Button>
          </div>
          <Button size="md" shape="pill" onClick={() => setConfirmOpen("confirm")} disabled={!view.rooms.length}>
            <Check aria-hidden />
            {view.confirmed ? "Confirmed" : "Confirm & Notify"}
          </Button>
        </>
      }
    >
      {!view.rooms.length ? (
        <Card className="p-card">
          <EmptyState icon={Grid3x3} title="No seating yet" description="Publish the routine, then generate seating: classes are mixed so classmates never sit side by side." action={<Button shape="pill" onClick={runRegenerate} loading={regenerate.isPending}>Generate seating</Button>} />
        </Card>
      ) : (
        <Stagger className="space-y-grid">
          <div className="grid gap-grid sm:grid-cols-2 min-[1360px]:grid-cols-4">
            <StaggerItem>
              <KpiCard
                highlighted
                iconStyle="tile"
                valueSize="lg"
                label="Students Seated"
                value={`${k.seated} / ${k.writing}`}
                leading={
                  <span className="relative flex h-16 w-16 shrink-0 items-center justify-center self-center">
                    <RingChart value={seatedPct} tone="inverse" thickness={5} className="absolute inset-0 h-16 w-16" label={`${seatedPct}% of students have a seat`} />
                    <UsersRound className="h-6 w-6" aria-hidden />
                  </span>
                }
                aside={
                  k.seated >= k.writing ? (
                    <CheckCircle2 className="h-7 w-7" aria-label="Everyone has a seat" />
                  ) : (
                    <StatusChip tone="warning">{k.writing - k.seated} left</StatusChip>
                  )
                }
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard iconStyle="tile" iconRound valueSize="lg" iconTone="info" icon={DoorOpen} label="Rooms Used" value={`${k.roomsUsed} of ${k.roomsTotal}`} footer={<ProgressBar value={k.roomsUsed} max={k.roomsTotal} size="xs" label={`${k.roomsUsed} of ${k.roomsTotal} rooms used`} />} />
            </StaggerItem>
            <StaggerItem>
              <KpiCard iconStyle="tile" iconRound valueSize="lg" iconTone="info" icon={UserRound} label="Invigilators" value={`${k.assigned} assigned`} footer={k.unassigned ? <StatusChip tone="warning">{k.unassigned} unassigned</StatusChip> : <StatusChip tone="success">Every room covered</StatusChip>} />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                iconStyle="tile"
                iconRound
                valueSize="lg"
                icon={Scale}
                label="Duties per Teacher"
                value={`avg ${k.avgDuties}`}
                footer={
                  <span className="flex items-center gap-2 text-sm text-fg">
                    range {k.minDuties}–{k.maxDuties}
                    {k.maxDuties - k.minDuties <= 2 ? <CheckCircle2 className="h-5 w-5 text-success" aria-label="Balanced" /> : <StatusChip tone="warning">Uneven</StatusChip>}
                  </span>
                }
              />
            </StaggerItem>
          </div>

          <div className={ROWS}>
            <StaggerItem>
              <Card title={`${view.room?.name ?? "Room"} · Seat Plan`} icon={Grid3x3} menu={planMenu} className="h-full">
                <div role="group" aria-label="Room" className="mb-2.5 flex gap-1 overflow-x-auto pb-0.5 scrollbar-none">
                  {view.rooms.map((r) => {
                    const on = r.room.id === view.room?.id;
                    return (
                      <Tooltip key={r.room.id}>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            aria-pressed={on}
                            onClick={() => onRoom(r.room.id)}
                            className={cn("shrink-0 rounded-control px-2.5 py-1 text-xs font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60", on ? "bg-primary text-primary-foreground" : "bg-surface-muted text-fg hover:bg-primary-soft")}
                          >
                            {r.room.name}
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>
                          {r.count} students · {r.classes.join(", ")}
                        </TooltipContent>
                      </Tooltip>
                    );
                  })}
                </div>
                {view.room && (
                  <SeatMap
                    room={view.room}
                    seats={view.seats}
                    wave={wave}
                    canSwap={(a, b) => examService.checkSeatSwap(examId, view.date, a, b).reason}
                    onSwap={(a, b) => swap.mutate({ examId, date: view.date, a, b }, { onError: (e) => toast.error(errorText(e)) })}
                  />
                )}
              </Card>
            </StaggerItem>
            <StaggerItem>
              <Card title={`Invigilators — ${weekdayName(view.date)} ${formatDay(view.date)}`} icon={UsersRound} className="h-full">
                <DataTable empty={{ title: "No invigilators yet", description: "Generate the seat plan to assign them." }} caption="Invigilators by room" columns={dutyColumns} rows={view.duties} rowKey={(d) => d.id} density="compact" minWidth="min-w-0 sm:min-w-[24rem]" stickyHeader maxHeight="max-h-[19.5rem]" />
              </Card>
            </StaggerItem>
          </div>

          <div className={ROWS}>
            <StaggerItem>
              <Card title="Duty Balance" icon={BarChart3} className="h-full" subtitle={undefined}>
                <PillBarChart
                  title="Invigilation duties per teacher (most to fewest)"
                  // First names fit under narrow columns on phones.
                  data={view.balance.map((b) => ({ label: phone ? b.name.split(" ")[0] : b.name, fullLabel: b.name, value: b.duties }))}
                  height={52}
                  max={balanceMax}
                  radius={6}
                  maxBarSize={60}
                  valueLabels
                  defaultActive={-1}
                  tone={(d) => ((d.value ?? 0) >= balanceMax ? "mid" : "light")}
                  reference={{ value: k.avgDuties, label: `Avg ${k.avgDuties}` }}
                />
              </Card>
            </StaggerItem>
            <StaggerItem>
              <Card title="Seating Rules" icon={Settings} className="h-full">
                {(
                  [
                    ["mixClasses", "Mix classes in each room"],
                    ["gapSeat", "Keep 1 empty seat between students"],
                    ["separateSiblings", "Separate siblings"],
                    ["groundFloorSpecialNeeds", "Ground floor for students with special needs"],
                  ] as const
                ).map(([key, title]) => (
                  <RuleToggleRow
                    key={key}
                    className="py-1.5"
                    title={title}
                    checked={view.rules[key]}
                    onCheckedChange={(v) =>
                      saveRules.mutate(
                        { ...view.rules, [key]: v },
                        { onSuccess: () => toast.success("Rule saved.", { description: "Regenerate seating to apply it.", action: { label: "Regenerate", onClick: runRegenerate } }), onError: (e) => toast.error(errorText(e)) },
                      )
                    }
                  />
                ))}
              </Card>
            </StaggerItem>
          </div>
        </Stagger>
      )}

      <AdmitCardsDialog
        open={admitOpen}
        onOpenChange={setAdmitOpen}
        examId={examId}
        onPrint={(cards) => {
          setPrintData({ cards });
          setPrintKind("admit");
          setAdmitOpen(false);
          print();
        }}
      />
      <ConfirmDialog
        open={confirmOpen === "confirm"}
        onOpenChange={(o) => !o && setConfirmOpen(null)}
        title="Confirm seating and notify?"
        description={`Invigilators see their rooms in the Teacher Timetable for ${formatRange(view.exam.startDate, view.exam.endDate)}; students get seat plans and admit cards.`}
        confirmLabel="Confirm & Notify"
        loading={confirm.isPending}
        onConfirm={() => confirm.mutate(examId, { onSuccess: () => (setConfirmOpen(null), toast.success("Seating confirmed — teachers and students notified.")), onError: (e) => (setConfirmOpen(null), toast.error(errorText(e))) })}
      />
      <ConfirmDialog open={confirmOpen === "regenerate"} onOpenChange={(o) => !o && setConfirmOpen(null)} variant="danger" title="Regenerate seating for every exam day?" description="Seats and invigilators are reassigned; manual swaps are lost." confirmLabel="Regenerate" loading={regenerate.isPending} onConfirm={runRegenerate} />

      {printing && printKind === "seats" && printData.rooms && (
        <PrintSheet title={`${view.exam.name} seat plans`}>
          {printData.rooms.map(({ room, seats }) => (
            <section key={room.id} className="break-after-page p-4 text-black">
              <h1 className="text-xl font-semibold">
                {room.name} · {formatWeekday(view.date)}
              </h1>
              <p className="mb-4 text-sm">{view.exam.name}</p>
              <p className="mx-auto mb-3 w-1/2 border border-black py-1 text-center text-sm">Teacher Desk</p>
              <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${room.cols}, 1fr)` }}>
                {Array.from({ length: room.rows * room.cols }, (_, i) => {
                  const s = seats.find((x) => x.row === Math.floor(i / room.cols) && x.col === i % room.cols);
                  return (
                    <div key={i} className="border border-black p-1 text-center text-xs">
                      <b>{i + 1}</b>
                      <br />
                      {s ? `${s.sectionShort} · ${s.roll}` : "—"}
                      <br />
                      {s?.name ?? ""}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </PrintSheet>
      )}
      {printing && printKind === "admit" && printData.cards && (
        <PrintSheet title={`${view.exam.name} admit cards`}>
          <div className="grid grid-cols-2 gap-3 p-2 text-black">
            {printData.cards.map((c) => (
              <article key={c.student.id} className="break-inside-avoid border border-black p-3 text-xs">
                <SchoolEmblem className="mx-auto mb-1 h-10 w-10" />
                <p className="text-center text-base font-semibold">{schoolName()}</p>
                <p className="text-center">Admit Card · {c.exam.name}</p>
                <p className="mt-2">
                  <b>{c.student.name}</b> · {c.student.sectionShort} · Roll {c.student.roll}
                </p>
                <p>
                  {c.room ?? "Room —"} · Seat {c.seat ?? "—"}
                </p>
                <table className="mt-2 w-full">
                  <tbody>
                    {c.papers.map((p) => (
                      <tr key={`${p.date}-${p.subject}`}>
                        <td>{formatWeekday(p.date)}</td>
                        <td>{p.subject}</td>
                        <td>
                          {formatTime(p.start)}–{formatTime(p.end)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-3 text-right">Principal ____________</p>
              </article>
            ))}
          </div>
        </PrintSheet>
      )}
    </ExamPage>
  );
}

/** Best free teachers for an open room: two quick picks and the full list behind "Suggest". */
function Suggestions({ dutyId, room, onPick }: { dutyId: string; room: string; onPick: (teacherId: string) => void }) {
  const q = useDutySuggestions(dutyId);
  if (q.isPending) return <span className="text-2xs text-fg-muted">Finding free teachers…</span>;
  if (!q.data?.length) return <span className="text-2xs text-danger">Nobody is free</span>;
  return (
    <span className="flex items-center gap-1.5">
      <Dropdown
        label={`Suggested for ${room}`}
        align="end"
        onSelect={onPick}
        items={q.data.map((s) => ({ value: s.teacherId, label: `${shortName(s.name)} — ${s.reason}` }))}
        trigger={
          <Button size="xs" variant="ai-outline" shape="pill" className="h-6 gap-1 px-2">
            <Sparkles aria-hidden />
            Suggest
          </Button>
        }
      />
      <span className="flex -space-x-1.5" role="group" aria-label={`Quick picks for ${room}`}>
        {q.data.slice(0, 2).map((s) => (
          <Tooltip key={s.teacherId}>
            <TooltipTrigger asChild>
              <button type="button" onClick={() => onPick(s.teacherId)} aria-label={`Assign ${shortName(s.name)}`} className="rounded-pill transition-transform duration-fast hover:z-10 hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                <PersonAvatar name={s.name} src={s.photoUrl} size="xs" ring />
              </button>
            </TooltipTrigger>
            <TooltipContent>
              Assign {shortName(s.name)} — {s.reason}
            </TooltipContent>
          </Tooltip>
        ))}
      </span>
    </span>
  );
}

function AdmitCardsDialog({ open, onOpenChange, examId, onPrint }: { open: boolean; onOpenChange: (o: boolean) => void; examId: string; onPrint: (cards: AdmitCard[]) => void }) {
  const ref = useExamReference();
  const sections = (ref.data?.classes ?? []).flatMap((c) => c.sections.map((s) => ({ value: s.id, label: s.short })));
  const [section, setSection] = useState("c10-A");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm bg-surface">
        <DialogHeader>
          <DialogTitle>Admit Cards</DialogTitle>
          <DialogDescription>One card per student with the routine, room and seat. Prints two to a page.</DialogDescription>
        </DialogHeader>
        <PremiumSelect aria-label="Class" value={section} onChange={setSection} options={sections} />
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                onPrint(await examService.getAdmitCards(examId, section));
              } catch (e) {
                toast.error(errorText(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            <Printer aria-hidden />
            Print
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
