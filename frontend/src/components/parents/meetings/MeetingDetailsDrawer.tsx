import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarClock, MessageSquare, NotebookPen, Plus, ShieldCheck, Sparkles, TrendingDown, TrendingUp, UserX, Video, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { ActionDialog } from "@/components/academics/shared";
import { Sparkline } from "@/components/charts/Sparkline";
import { AiSuggestionBox } from "@/components/communication/CommBits";
import { commPaths } from "@/components/communication/meta";
import { MODE, PURPOSE, STATUS } from "@/components/parents/meetings/meetingMeta";
import { ChildChips, ModeChip } from "@/components/parents/meetings/MeetingsWidgets";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/DateInput";
import { Drawer } from "@/components/ui/drawer";
import { ErrorState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { TimeSelect } from "@/components/ui/TimeSelect";
import { useMeetingDetail, useMeetingWrite } from "@/hooks/parents/useMeetings";
import { useFormat } from "@/hooks/useFormat";
import { panelSwap } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { aiService } from "@/services/aiService";
import { meetingsService } from "@/services/meetingsService";
import type { ActionItem, AgendaItem, MeetingChildFacts, MeetingDetail } from "@/types/meetings";

type Tab = "brief" | "notes" | "summary";
const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

function Stat({ label, value, aside, tone }: { label: string; value: string; aside?: React.ReactNode; tone?: "danger" | "warning" }) {
  return (
    <div className="rounded-tile border border-border/60 bg-surface px-3 py-2.5">
      <p className="text-xs text-fg-muted">{label}</p>
      <p className={cn("flex items-center gap-1.5 text-lg font-semibold tabular text-fg", tone === "danger" && "text-danger", tone === "warning" && "text-warning")}>
        {value}
        {aside}
      </p>
    </div>
  );
}

function Snapshot({ facts }: { facts: MeetingChildFacts }) {
  const format = useFormat();
  const lastMath = facts.math.at(-1)?.pct ?? null;
  const delta = facts.math.length >= 2 ? facts.math[facts.math.length - 1].pct - facts.math[0].pct : 0;
  return (
    <section aria-label="Student snapshot" className="space-y-3">
      <h3 className="text-sm font-semibold text-fg">Student Snapshot</h3>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Attendance" value={facts.attendancePct === null ? "—" : `${Math.round(facts.attendancePct)}%`} tone={facts.attendancePct !== null && facts.attendancePct < 80 ? "danger" : undefined} />
        <Stat label="Last GPA" value={facts.gpa === null ? (facts.lastPct === null ? "—" : `${facts.lastPct}%`) : facts.gpa.toFixed(2)} />
        <Stat
          label="Math"
          value={lastMath === null ? "—" : `${lastMath}%`}
          tone={delta < -4 ? "warning" : undefined}
          aside={delta < -4 ? <TrendingDown className="h-4 w-4 text-danger" aria-label={`Down ${Math.abs(delta)} points`} /> : delta > 4 ? <TrendingUp className="h-4 w-4 text-success" aria-label={`Up ${delta} points`} /> : null}
        />
        <Stat label="Fees due" value={facts.duePaisa ? format.money(facts.duePaisa) : "None"} tone={facts.duePaisa ? "danger" : undefined} />
      </div>
      {facts.math.length < 2 ? (
        <p className="text-xs text-fg-muted">The Math trend shows once {facts.firstName} has results from two exams.</p>
      ) : (
        <div className="rounded-tile border border-border/60 px-3 pb-2 pt-3">
          <p className="mb-2 text-xs font-medium text-fg-muted">Math over {facts.math.length} exams</p>
          <Sparkline data={facts.math.map((m) => m.pct)} area tone={delta < -4 ? "absent" : "brand"} label={`Math: ${facts.math.map((m) => `${m.exam} ${m.pct}%`).join(", ")}`} className="h-16 w-full" />
          <div className="mt-1 flex justify-between text-xs text-fg-muted">
            {facts.math.map((m) => (
              <span key={m.exam} className="tabular">
                {m.exam} · {m.pct}%
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function BriefCard({ id, facts }: { id: string; facts: MeetingChildFacts }) {
  const brief = useQuery({ queryKey: ["parents", "meetings", "brief", id], queryFn: () => aiService.meetingBrief(facts), staleTime: Infinity });
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  useEffect(() => setText(brief.data?.text ?? ""), [brief.data]);
  return (
    <Card variant="ai" className="p-card">
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-ai" aria-hidden />
          <h3 className="flex-1 text-sm font-semibold text-fg">Meeting Brief</h3>
          {brief.data && (
            <Button variant="ghost" size="xs" shape="pill" onClick={() => setEditing((e) => !e)}>
              {editing ? "Done" : "Edit"}
            </Button>
          )}
        </div>
        {brief.isPending ? (
          <div className="space-y-2">
            <Skeleton className="h-4 w-full bg-ai-light" />
            <Skeleton className="h-4 w-4/5 bg-ai-light" />
          </div>
        ) : brief.isError ? (
          <ErrorState compact title="Brief unavailable" onRetry={() => void brief.refetch()} />
        ) : (
          <>
            {editing ? <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} aria-label="Meeting brief" /> : <p className="text-sm text-fg">{text}</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-fg-muted">Talking points</p>
                <ul className="list-disc space-y-1 pl-4 text-sm text-fg">
                  {brief.data?.talkingPoints.map((t) => <li key={t}>{t}</li>)}
                </ul>
              </div>
              <div>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-fg-muted">Ask the parent</p>
                <ul className="list-disc space-y-1 pl-4 text-sm text-fg">
                  {brief.data?.askParent.map((t) => <li key={t}>{t}</li>)}
                </ul>
              </div>
            </div>
            <p className="text-xs text-fg-muted">Based on attendance, results and homework records. A suggestion — check it before the meeting.</p>
          </>
        )}
      </div>
    </Card>
  );
}

function AgendaList({ items, onToggle }: { items: AgendaItem[]; onToggle?: (id: string) => void }) {
  if (!items.length) return <p className="text-sm text-fg-muted">No agenda yet.</p>;
  return (
    <ul className="space-y-1">
      {items.map((a) => (
        <li key={a.id}>
          <label className={cn("flex items-center gap-3 rounded-control px-2 py-1.5", onToggle && "cursor-pointer hover:bg-surface-muted")}>
            <Checkbox checked={a.done} disabled={!onToggle} onCheckedChange={() => onToggle?.(a.id)} aria-label={a.text} />
            <span className={cn("flex-1 text-sm text-fg", a.done && "text-fg-muted line-through")}>{a.text}</span>
            <span className="text-xs tabular text-fg-muted">{a.minutes} min</span>
          </label>
        </li>
      ))}
    </ul>
  );
}

function BriefTab({ d }: { d: MeetingDetail }) {
  const format = useFormat();
  return (
    <div className="space-y-5">
      {d.facts && <Snapshot facts={d.facts} />}
      {d.facts && <BriefCard id={d.row.id} facts={d.facts} />}
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-fg">Agenda</h3>
        <AgendaList items={d.row.agenda} />
      </section>
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-fg">Past Meetings</h3>
        {d.past.length === 0 ? (
          <p className="text-sm text-fg-muted">First meeting with this family.</p>
        ) : (
          <ul className="divide-y divide-border/60 rounded-tile border border-border/60">
            {d.past.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-3 py-2.5">
                <span className="w-24 shrink-0 text-xs tabular text-fg-muted">{format.date(p.start.slice(0, 10))}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-fg">{p.topic || PURPOSE[p.purpose]}</span>
                  <span className="block truncate text-xs text-fg-muted">{p.summary?.en ?? p.outcome ?? `with ${p.staff.map((s) => s.name).join(", ")}`}</span>
                </span>
                <StatusChip tone={STATUS[p.status].tone}>{STATUS[p.status].label}</StatusChip>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="flex items-center gap-2 rounded-control bg-surface-muted px-3 py-2 text-xs text-fg-muted">
        <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden />
        Transcription only with parent's consent.
      </p>
    </div>
  );
}

function ActionItems({ items, onChange }: { items: ActionItem[]; onChange: (items: ActionItem[]) => void }) {
  const [text, setText] = useState("");
  const add = () => {
    if (!text.trim()) return;
    onChange([...items, { id: `ai-${Date.now()}`, text: text.trim(), owner: "school", done: false }]);
    setText("");
  };
  return (
    <div className="space-y-2">
      <ul className="space-y-1">
        {items.map((a) => (
          <li key={a.id} className="flex items-center gap-3 rounded-control px-2 py-1.5 hover:bg-surface-muted">
            <Checkbox checked={a.done} onCheckedChange={() => onChange(items.map((x) => (x.id === a.id ? { ...x, done: !x.done } : x)))} aria-label={`Done: ${a.text}`} />
            <span className={cn("min-w-0 flex-1 text-sm text-fg", a.done && "text-fg-muted line-through")}>{a.text}</span>
            <button type="button" onClick={() => onChange(items.map((x) => (x.id === a.id ? { ...x, owner: x.owner === "school" ? "parent" : "school" } : x)))} aria-label={`Who does it: ${a.owner}. Switch`}>
              <StatusChip tone={a.owner === "school" ? "brand" : "neutral"}>{a.owner === "school" ? "School" : "Parent"}</StatusChip>
            </button>
            <button type="button" onClick={() => onChange(items.filter((x) => x.id !== a.id))} aria-label={`Remove ${a.text}`} className="rounded-pill p-1 text-fg-muted hover:bg-surface">
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Add an action item" aria-label="New action item" />
        <Button variant="outline" shape="pill" onClick={add} disabled={!text.trim()}>
          <Plus aria-hidden />
          Add
        </Button>
      </div>
    </div>
  );
}

/** A meeting: Brief before it, Notes during it, Summary after it. */
export function MeetingDetailsDrawer({ id, now, onClose }: { id: string | null; now: string; onClose: () => void }) {
  const format = useFormat();
  const navigate = useNavigate();
  const q = useMeetingDetail(id);
  const d = q.data;
  const [tab, setTab] = useState<Tab>("brief");
  const [agenda, setAgenda] = useState<AgendaItem[]>([]);
  const [notes, setNotes] = useState("");
  const [lang, setLang] = useState<"en" | "ne">("en");
  const [summary, setSummary] = useState({ en: "", ne: "" });
  const [actions, setActions] = useState<ActionItem[]>([]);
  const [tidy, setTidy] = useState<{ open: boolean; loading: boolean; text: string }>({ open: false, loading: false, text: "" });
  const [busyAi, setBusyAi] = useState<"" | "extract" | "summary">("");
  const [moving, setMoving] = useState(false);
  const [newStart, setNewStart] = useState("");
  const saveNotes = useMeetingWrite(meetingsService.saveNotes);
  const saveSummary = useMeetingWrite(meetingsService.saveSummary);
  const reschedule = useMeetingWrite(meetingsService.reschedule);
  const noShow = useMeetingWrite(meetingsService.markNoShow);
  const cancel = useMeetingWrite(meetingsService.cancel);

  useEffect(() => {
    if (id) setTab("brief");
  }, [id]);
  useEffect(() => {
    if (!d) return;
    setAgenda(d.row.agenda);
    setNotes(d.row.notes);
    setSummary(d.row.summary ?? { en: "", ne: "" });
    setActions(d.row.actionItems);
    setLang(d.row.nepali ? "ne" : "en");
    setTidy({ open: false, loading: false, text: "" });
    // Only when another meeting opens: a save refetches, and the edits on screen stay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d?.row.id]);

  const row = d?.row;
  const parent = row?.parents[0];
  const started = row ? row.start <= now || row.status === "live" || row.status === "done" : false;
  const canNoShow = row ? (row.status === "live" || row.status === "upcoming") && (row.status === "live" || started) : false;

  const runTidy = async () => {
    setTidy({ open: true, loading: true, text: "" });
    try {
      setTidy({ open: true, loading: false, text: await aiService.tidyMeetingNotes(notes) });
    } catch (e) {
      setTidy({ open: false, loading: false, text: "" });
      toast.error(errorText(e, "Couldn't tidy the notes."));
    }
  };
  const runExtract = async () => {
    setBusyAi("extract");
    try {
      const found = await aiService.extractActionItems(notes);
      const fresh = found.filter((f) => !actions.some((a) => a.text.toLowerCase() === f.text.toLowerCase()));
      setActions((a) => [...a, ...fresh.map((f, i) => ({ id: `ai-${Date.now()}-${i}`, text: f.text, owner: f.owner, done: false }))]);
      toast.success(fresh.length ? `${fresh.length} action item${fresh.length === 1 ? "" : "s"} suggested` : "No new action items found", { description: fresh.length ? "Review them on the Summary tab." : undefined });
    } catch (e) {
      toast.error(errorText(e, "Couldn't read the notes."));
    } finally {
      setBusyAi("");
    }
  };
  const runSummary = async () => {
    if (!d) return;
    setBusyAi("summary");
    try {
      setSummary(await aiService.summarizeMeeting({ facts: d.facts, notes, agenda: agenda.map((a) => a.text) }));
    } catch (e) {
      toast.error(errorText(e, "Couldn't write the summary."));
    } finally {
      setBusyAi("");
    }
  };

  const doSaveNotes = () =>
    row &&
    saveNotes.mutate({ id: row.id, notes, agenda }, { onSuccess: () => toast.success("Notes saved"), onError: (e) => toast.error(errorText(e, "Couldn't save the notes.")) });
  const doSaveSummary = (send: boolean) =>
    row &&
    saveSummary.mutate(
      { id: row.id, summary, actionItems: actions, send },
      {
        onSuccess: () => toast.success(send ? "Summary sent to the parent" : "Summary saved", { description: send ? "School action items were added to Follow-ups." : undefined }),
        onError: (e) => toast.error(errorText(e, "Couldn't save the summary.")),
      },
    );

  const footer = row && (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex gap-2">
        {canNoShow && (
          <Button
            variant="outline"
            shape="pill"
            disabled={noShow.isPending}
            onClick={() => noShow.mutate(row.id, { onSuccess: () => toast.success("Marked as no-show"), onError: (e) => toast.error(errorText(e, "Couldn't update.")) })}
          >
            <UserX aria-hidden />
            Mark as No-show
          </Button>
        )}
        {row.status === "upcoming" && !started && (
          <Button
            variant="ghost"
            shape="pill"
            className="text-danger"
            disabled={cancel.isPending}
            onClick={() =>
              cancel.mutate(row.id, {
                onSuccess: () => {
                  toast.success("Meeting cancelled", { description: "The parent was told." });
                  onClose();
                },
                onError: (e) => toast.error(errorText(e, "Couldn't cancel.")),
              })
            }
          >
            Cancel meeting
          </Button>
        )}
      </div>
      {tab === "notes" ? (
        <Button shape="pill" onClick={doSaveNotes} disabled={saveNotes.isPending}>
          {saveNotes.isPending ? "Saving…" : "Save Notes"}
        </Button>
      ) : tab === "summary" ? (
        <div className="flex gap-2">
          <Button variant="outline" shape="pill" onClick={() => doSaveSummary(false)} disabled={saveSummary.isPending || !summary.en.trim()}>
            Save
          </Button>
          <Button shape="pill" onClick={() => doSaveSummary(true)} disabled={saveSummary.isPending || !summary.en.trim()}>
            Send to Parent
          </Button>
        </div>
      ) : (
        <Button shape="pill" onClick={() => setTab("notes")}>
          <NotebookPen aria-hidden />
          Start Notes
        </Button>
      )}
    </div>
  );

  return (
    <>
      <Drawer
        open={Boolean(id)}
        onOpenChange={(o) => !o && onClose()}
        title={
          row ? (
            <span className="flex items-center gap-3">
              <PersonAvatar name={parent?.name ?? "Parent"} src={parent?.photo ?? undefined} size="md" />
              <span className="min-w-0">
                <span className="block truncate">{row.parents.map((p) => p.name).join(", ")}</span>
                <span className="block truncate text-xs font-normal text-fg-muted">
                  {row.children.map((c) => `${c.firstName} · ${c.label}`).join(", ")} · {format.date(row.start.slice(0, 10), { style: "weekdayDay" })} · {format.time(row.start.slice(11, 16))} · {row.durationMin} min
                </span>
              </span>
            </span>
          ) : (
            "Meeting"
          )
        }
        widthClassName="sm:max-w-2xl"
        footer={footer}
      >
        {q.isPending ? (
          <div className="space-y-3 p-5">
            <Skeleton className="h-9 w-2/3" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : q.isError || !d || !row ? (
          <div className="p-5">
            <ErrorState compact title="Couldn't open this meeting" onRetry={() => void q.refetch()} />
          </div>
        ) : (
          <div className="space-y-5 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <ModeChip mode={row.mode} />
              <StatusChip tone={row.status === "upcoming" ? (row.confirmed ? "success" : "warning") : STATUS[row.status].tone}>
                {row.status === "upcoming" ? (row.confirmed ? "Confirmed" : "Not confirmed") : STATUS[row.status].label}
              </StatusChip>
              <StatusChip tone="neutral">{row.topic || PURPOSE[row.purpose]}</StatusChip>
              <span className="ml-auto text-xs text-fg-muted">with {row.staff.map((s) => s.name).join(", ")}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {row.link && MODE[row.mode].online && (
                <Button shape="pill" onClick={() => window.open(row.link, "_blank", "noopener,noreferrer")}>
                  <Video aria-hidden />
                  {MODE[row.mode].join}
                </Button>
              )}
              {(row.status === "upcoming" || row.status === "requested" || row.status === "no-show") && (
                <Button
                  variant="outline"
                  shape="pill"
                  onClick={() => {
                    setNewStart(row.start);
                    setMoving(true);
                  }}
                >
                  <CalendarClock aria-hidden />
                  Reschedule
                </Button>
              )}
              <Button variant="outline" shape="pill" onClick={() => navigate(commPaths.compose({ to: `people:${row.parentIds.join(",")}`, title: "About our meeting" }))}>
                <MessageSquare aria-hidden />
                Message
              </Button>
            </div>
            {row.children.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                <ChildChips row={row} />
              </div>
            )}

            <SegmentedControl
              options={[
                { value: "brief", label: "Brief" },
                { value: "notes", label: "Notes" },
                { value: "summary", label: "Summary" },
              ]}
              value={tab}
              onChange={(v) => setTab(v as Tab)}
              ariaLabel="Meeting sections"
              stretch
            />

            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={tab} variants={panelSwap} initial="hidden" animate="show" exit="exit" role="tabpanel" aria-label={tab}>
                {tab === "brief" && <BriefTab d={d} />}
                {tab === "notes" && (
                  <div className="space-y-5">
                    <section className="space-y-2">
                      <h3 className="text-sm font-semibold text-fg">Agenda</h3>
                      <AgendaList items={agenda} onToggle={(aid) => setAgenda((list) => list.map((a) => (a.id === aid ? { ...a, done: !a.done } : a)))} />
                    </section>
                    <section className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-fg">Notes</h3>
                        <div className="flex gap-2">
                          <Button variant="ai-outline" size="sm" shape="pill" onClick={runTidy} disabled={!notes.trim() || tidy.loading}>
                            <Sparkles aria-hidden />
                            Tidy notes
                          </Button>
                          <Button variant="ai-outline" size="sm" shape="pill" onClick={runExtract} disabled={!notes.trim() || busyAi === "extract"}>
                            <Sparkles aria-hidden />
                            {busyAi === "extract" ? "Reading…" : "Extract action items"}
                          </Button>
                        </div>
                      </div>
                      <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={8} placeholder="What was said, what was agreed…" aria-label="Meeting notes" />
                      <AiSuggestionBox
                        open={tidy.open}
                        loading={tidy.loading}
                        text={tidy.text}
                        onUse={() => {
                          setNotes(tidy.text);
                          setTidy({ open: false, loading: false, text: "" });
                        }}
                        onDismiss={() => setTidy({ open: false, loading: false, text: "" })}
                      />
                      <p className="flex items-center gap-2 text-xs text-fg-muted">
                        <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden />
                        Transcription only with parent's consent. Notes are typed by staff.
                      </p>
                    </section>
                  </div>
                )}
                {tab === "summary" && (
                  <div className="space-y-5">
                    <section className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-fg">Summary for the parent</h3>
                        <div className="flex items-center gap-2">
                          <SegmentedControl
                            options={[
                              { value: "en", label: "English" },
                              { value: "ne", label: "नेपाली" },
                            ]}
                            value={lang}
                            onChange={(v) => setLang(v as "en" | "ne")}
                            ariaLabel="Summary language"
                          />
                          <Button variant="ai" size="sm" shape="pill" onClick={runSummary} disabled={busyAi === "summary"}>
                            <Sparkles aria-hidden />
                            {busyAi === "summary" ? "Writing…" : summary.en ? "Rewrite" : "Write summary"}
                          </Button>
                        </div>
                      </div>
                      <Textarea
                        value={summary[lang]}
                        onChange={(e) => setSummary((s) => ({ ...s, [lang]: e.target.value }))}
                        rows={6}
                        placeholder={busyAi === "summary" ? "Writing…" : "Write it yourself, or let ✨ draft it from your notes."}
                        aria-label={`Summary in ${lang === "en" ? "English" : "Nepali"}`}
                      />
                      <p className="text-xs text-fg-muted">A suggestion — edit before sending. {row.nepali ? "This parent gets the Nepali version." : "This parent gets the English version."}</p>
                    </section>
                    <section className="space-y-2">
                      <h3 className="text-sm font-semibold text-fg">Action items</h3>
                      <ActionItems items={actions} onChange={setActions} />
                    </section>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        )}
      </Drawer>

      <ActionDialog
        open={moving}
        onClose={() => setMoving(false)}
        title="Reschedule"
        description="The parent is told and asked to confirm the new time."
        confirm="Move meeting"
        busy={reschedule.isPending}
        disabled={!newStart || newStart === row?.start}
        onConfirm={() =>
          row &&
          reschedule.mutate(
            { id: row.id, start: newStart },
            {
              onSuccess: () => {
                toast.success("Meeting moved", { description: `${format.date(newStart.slice(0, 10), { style: "weekdayDay" })} at ${format.time(newStart.slice(11, 16))}` });
                setMoving(false);
              },
              onError: (e) => toast.error(errorText(e, "Couldn't move the meeting.")),
            },
          )
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <DatePicker value={newStart.slice(0, 10)} onChange={(v) => setNewStart(`${v}T${newStart.slice(11, 16) || "15:00"}`)} label="New date" />
          <TimeSelect value={newStart.slice(11, 16)} onChange={(t) => setNewStart(`${newStart.slice(0, 10)}T${t}`)} from="07:00" to="19:00" step={15} aria-label="New time" />
        </div>
      </ActionDialog>
    </>
  );
}
