import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, BarChart3, Bell, Bus, ChartLine, ClipboardList, FileText, Lock, MessageSquareQuote, Plus, Send, Sparkles, Star, Trash2, Users, UsersRound, UtensilsCrossed, XCircle } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { CommPage } from "@/components/communication/CommPage";
import { commPaths, fmtCount, shortDate } from "@/components/communication/meta";
import { RingChart } from "@/components/charts/RingChart";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card, CardMenu } from "@/components/ui/card";
import { DateInput } from "@/components/ui/DateInput";
import { Drawer } from "@/components/ui/drawer";
import { Dropdown } from "@/components/ui/Dropdown";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ListSkeleton } from "@/components/ui/ListItem";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StarRating } from "@/components/ui/StarRating";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { useCloseSurvey, useCommNow, usePublishSurvey, useRemindSurvey, useSaveSurvey, useSurveyKpis, useSurveyResults, useSurveys } from "@/hooks/communication/useCommunication";
import { useUrlState } from "@/hooks/useUrlState";
import { addDays } from "@/lib/communication/time";
import { cn } from "@/lib/utils";
import { aiService } from "@/services/aiService";
import type { AudienceRule, QuestionType, Survey, SurveyQuestion, SurveyResults } from "@/types/communication";

const ICON: Record<Survey["icon"], { icon: typeof Users; tone: string }> = {
  parents: { icon: UsersRound, tone: "bg-primary-soft text-primary" },
  bus: { icon: Bus, tone: "bg-warning-soft text-warning" },
  food: { icon: UtensilsCrossed, tone: "bg-success-soft text-success" },
  teacher: { icon: Users, tone: "bg-info-soft text-info" },
  general: { icon: ClipboardList, tone: "bg-surface-muted text-fg-muted" },
};
const STATUS: Record<Survey["status"], { label: string; tone: "success" | "info" | "neutral" | "violet" }> = {
  active: { label: "Active", tone: "success" },
  scheduled: { label: "Scheduled", tone: "info" },
  draft: { label: "Draft", tone: "neutral" },
  closed: { label: "Closed", tone: "violet" },
};
const SENTIMENT = { positive: { label: "Positive", tone: "success" as const }, suggestion: { label: "Suggestion", tone: "info" as const }, concern: { label: "Concern", tone: "danger" as const } };

/** Communication › Surveys: quick polls and feedback, results by class, and a ✨ summary to act on. */
export function SurveysPage() {
  const [url, setUrl] = useUrlState({ id: "", create: "" });
  const surveys = useSurveys();
  const selectedId = url.id || surveys.data?.find((s) => s.responses > 0)?.id || null;
  const [editing, setEditing] = useState<Survey | null | "new">(url.create ? "new" : null);
  useEffect(() => {
    if (url.create) setUrl({ create: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const selected = surveys.data?.find((s) => s.id === selectedId) ?? null;

  return (
    <CommPage
      crumbs={[{ label: "Surveys" }]}
      title="Surveys & Feedback"
      description="Quick polls and feedback from parents, students and teachers."
      actions={
        <>
          <Dropdown
            label="Start from a template"
            onSelect={(id) => {
              const src = surveys.data?.find((x) => x.id === id);
              if (src) setEditing({ ...src, id: "", title: `${src.title.replace(/ — .*/, "")} (copy)`, status: "draft", responses: 0 });
            }}
            items={(surveys.data ?? []).map((x) => ({ value: x.id, label: x.title }))}
            trigger={
              <Button variant="outline-primary" shape="pill" size="lg">
                <FileText aria-hidden />
                Templates
              </Button>
            }
          />
          <Button permission="communication.create" shape="pill" size="lg" onClick={() => setEditing("new")}>
            <Plus aria-hidden />
            New Survey
          </Button>
        </>
      }
    >
      <Stagger className="space-y-grid">
        <StaggerItem>
          <SurveyKpis />
        </StaggerItem>
        <div className="grid gap-grid xl:grid-cols-dash-3-2">
          <StaggerItem>
            <SurveyList selected={selectedId} onSelect={(id) => setUrl({ id })} onEdit={(s) => setEditing(s)} />
          </StaggerItem>
          <StaggerItem>
            <ResultsCard survey={selected} />
          </StaggerItem>
        </div>
        <div className="grid gap-grid xl:grid-cols-dash-3-2">
          <StaggerItem>
            <CommentsCard id={selectedId} />
          </StaggerItem>
          <StaggerItem>
            <SummaryCard survey={selected} />
          </StaggerItem>
        </div>
      </Stagger>
      <SurveyBuilder open={editing !== null} survey={editing === "new" ? null : editing} onOpenChange={(o) => !o && setEditing(null)} />
    </CommPage>
  );
}

function SurveyKpis() {
  const query = useSurveyKpis();
  return (
    <AsyncContent query={query} skeleton={<div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>}>
      {(k) => (
        <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard highlighted icon={ChartLine} label="Active Surveys" value={k.active} />
          <KpiCard icon={Users} label="Responses This Month" value={k.responsesThisMonth} format={fmtCount} trend={{ value: `${Math.abs(k.deltaPct)}%`, direction: k.deltaPct >= 0 ? "up" : "down", suffix: "vs last month" }} />
          <KpiCard icon={BarChart3} label="Avg. Response Rate" body={<div className="mt-card-body"><RingChart value={k.avgResponseRate} label={`Average response rate ${k.avgResponseRate}%`} size="lg" thickness={8} showValue /></div>} />
          <KpiCard
            icon={Star}
            label="Parent Satisfaction"
            value={k.satisfaction !== null ? `${k.satisfaction} / 5` : "—"}
            footer={k.satisfaction !== null ? <StarRating value={k.satisfaction} size="md" /> : undefined}
          />
        </div>
      )}
    </AsyncContent>
  );
}

function SurveyList({ selected, onSelect, onEdit }: { selected: string | null; onSelect: (id: string) => void; onEdit: (s: Survey) => void }) {
  const query = useSurveys();
  const now = useCommNow();
  const publish = usePublishSurvey();
  const close = useCloseSurvey();
  const remind = useRemindSurvey();
  return (
    <Card title="Surveys" icon={ClipboardList} className="h-full">
      <AsyncContent query={query} compact skeleton={<ListSkeleton rows={4} />} empty={{ title: "No surveys yet", icon: ClipboardList }}>
        {(list) => (
          <ul className="divide-y divide-border">
            {list.map((s) => {
              const ic = ICON[s.icon];
              const Icon = ic.icon;
              const pct = s.invited ? Math.round((s.responses / s.invited) * 100) : 0;
              return (
                <li key={s.id} className={cn("flex flex-wrap items-center gap-3 py-3", selected === s.id && "rounded-tile bg-primary-soft/40 px-2")}>
                  <span className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-tile", ic.tone)}>
                    <Icon className="h-6 w-6" aria-hidden />
                  </span>
                  <div className="min-w-[12rem] flex-1">
                    <p className="font-semibold text-fg">{s.title}</p>
                    <p className="text-xs text-fg-muted">
                      {s.audience.label}
                      {s.status !== "draft" && ` · ${fmtCount(s.responses)} responses · ${pct}%`} · closes {shortDate(s.closesAt)}
                    </p>
                    {s.status !== "draft" ? <ProgressBar value={pct} label={`${pct}% responded`} size="xs" className="mt-1.5 max-w-xs" /> : <div className="mt-1.5 h-1.5 max-w-xs rounded-pill bg-hatch" aria-hidden />}
                  </div>
                  <StatusChip tone={STATUS[s.status].tone} dot>
                    {STATUS[s.status].label}
                  </StatusChip>
                  {s.anonymous && (
                    <StatusChip tone="neutral">
                      <Lock className="h-3 w-3" aria-hidden />
                      Anonymous
                    </StatusChip>
                  )}
                  {s.status === "draft" ? (
                    <Button permission="communication.edit" variant="outline" size="sm" shape="pill" onClick={() => onEdit(s)}>
                      Edit
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" shape="pill" onClick={() => onSelect(s.id)} aria-pressed={selected === s.id}>
                      View results
                    </Button>
                  )}
                  <CardMenu
                    label={`Actions for ${s.title}`}
                    items={[
                      ...(s.status === "draft" ? [{ label: "Publish now", permission: "communication.create" as const, icon: Send, onSelect: () => publish.mutate(s.id, { onSuccess: () => toast.success(`${s.title} is live.`) }) }] : []),
                      ...(s.status === "active"
                        ? [
                            { label: "Remind non-responders", icon: Bell, onSelect: () => remind.mutate(s.id, { onSuccess: (r) => toast.success(`Reminder sent to ${fmtCount(r.recipients)} people.`) }) },
                            { label: "Close now", icon: XCircle, onSelect: () => close.mutate(s.id, { onSuccess: () => toast.success("Survey closed.") }) },
                          ]
                        : []),
                      { label: "Edit", permission: "communication.edit" as const, icon: FileText, onSelect: () => onEdit(s) },
                    ]}
                  />
                  {s.status === "active" && s.closesAt < now.slice(0, 10) && <span className="sr-only">Closing</span>}
                </li>
              );
            })}
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
}

function ResultsCard({ survey }: { survey: Survey | null }) {
  const query = useSurveyResults(survey?.id ?? null);
  return (
    <Card title={survey ? `Results — ${survey.title.replace(/ — .*/, "")}` : "Results"} icon={BarChart3} className="h-full">
      {!survey ? (
        <p className="py-10 text-center text-sm text-fg-muted">Pick a survey with responses.</p>
      ) : (
        <AsyncContent query={query} compact skeleton={<Skeleton className="h-64 w-full rounded-tile" />}>
          {(r) => (
            <div className="space-y-5">
              <ul className="space-y-2.5">
                {r.questions
                  .filter((q) => q.type !== "text")
                  .map((q) =>
                    q.type === "rating" ? (
                      <li key={q.id} className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)_2rem] items-center gap-3 text-sm">
                        <span className="truncate">{q.text}</span>
                        <ProgressBar value={((q.average ?? 0) / 5) * 100} label={`${q.text}: ${q.average} of 5`} size="md" tone={(q.average ?? 0) >= 4.2 ? "brand" : "warning"} />
                        <span className="text-right font-semibold tabular">{q.average?.toFixed(1)}</span>
                      </li>
                    ) : (
                      <li key={q.id} className="space-y-1.5 text-sm">
                        <p className="font-medium">{q.text}</p>
                        {q.options?.map((o) => {
                          const total = q.options!.reduce((a, x) => a + x.count, 0) || 1;
                          return (
                            <div key={o.label} className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)_2.5rem] items-center gap-3">
                              <span className="truncate text-fg-muted">{o.label}</span>
                              <ProgressBar value={(o.count / total) * 100} label={`${o.label}: ${o.count}`} size="sm" tone="brand-light" />
                              <span className="text-right tabular">{fmtCount(o.count)}</span>
                            </div>
                          );
                        })}
                      </li>
                    ),
                  )}
              </ul>
              {r.byClass.length > 0 && (
                <section aria-label="Response rate by class">
                  <p className="mb-2 text-sm font-medium text-fg">Response Rate by Class</p>
                  <div className="flex items-end gap-2 overflow-x-auto pb-1">
                    {r.byClass.slice(0, 8).map((c) => (
                      <div key={c.label} className="flex min-w-[2.75rem] flex-col items-center gap-1">
                        <span className="text-xs tabular text-fg">{c.pct}%</span>
                        <div className="flex h-16 w-8 items-end rounded-control bg-surface-muted">
                          <div className="w-full rounded-control bg-primary-light" style={{ height: `${c.pct}%` }} />
                        </div>
                        <span className="text-xs text-fg-muted">{c.label}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </AsyncContent>
      )}
    </Card>
  );
}

function CommentsCard({ id }: { id: string | null }) {
  const query = useSurveyResults(id);
  const [all, setAll] = useState(false);
  return (
    <Card
      title="What Parents Said"
      icon={MessageSquareQuote}
      className="h-full"
      actions={
        <Button variant="link" size="sm" onClick={() => setAll((x) => !x)}>
          {all ? "Show fewer" : "View All"} <ArrowRight aria-hidden />
        </Button>
      }
    >
      <AsyncContent query={query} compact skeleton={<ListSkeleton rows={2} />} isEmpty={(r: SurveyResults | null) => !r?.comments.length} empty={{ title: "No comments yet", icon: MessageSquareQuote }}>
        {(r) => (
          <ul className="grid gap-3 sm:grid-cols-3">
            {(all ? r.comments : uniqueBySentiment(r.comments)).map((c) => (
              <li key={c.id} className="flex flex-col gap-2 rounded-tile border border-border p-3">
                {c.rating !== null && <StarRating value={c.rating} />}
                <p className="flex-1 text-sm text-fg">“{c.text}”</p>
                <StatusChip tone={SENTIMENT[c.sentiment].tone} className="self-start">
                  {SENTIMENT[c.sentiment].label}
                </StatusChip>
              </li>
            ))}
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
}

/** One comment per sentiment first (positive, suggestion, concern). */
function uniqueBySentiment(list: SurveyResults["comments"]) {
  const out: SurveyResults["comments"] = [];
  for (const s of ["positive", "suggestion", "concern"] as const) {
    const c = list.find((x) => x.sentiment === s && !out.some((o) => o.text === x.text));
    if (c) out.push(c);
  }
  return out;
}

function SummaryCard({ survey }: { survey: Survey | null }) {
  const navigate = useNavigate();
  const results = useSurveyResults(survey?.id ?? null);
  const summary = useQuery({
    queryKey: ["comm", "survey-summary", survey?.id, results.data?.comments.length],
    queryFn: () =>
      aiService.summarizeSurvey({
        title: survey!.title,
        averages: results.data!.questions.filter((q) => q.average !== undefined).map((q) => ({ label: q.text, value: q.average! })),
        comments: results.data!.comments,
      }),
    enabled: !!survey && !!results.data,
    staleTime: Infinity,
  });
  return (
    <Card variant="ai" title="Feedback Summary" icon={Sparkles} className="h-full">
      {summary.isPending ? (
        <div className="space-y-2" aria-busy>
          <div className="h-3 w-4/5 animate-pulse rounded-pill bg-ai/15" />
          <div className="h-3 w-3/5 animate-pulse rounded-pill bg-ai/15" />
        </div>
      ) : summary.data ? (
        <div className="flex h-full flex-col gap-4">
          <p className="text-sm text-fg">{summary.data.text}</p>
          {summary.data.action && (
            <Button variant="ai-outline" shape="pill" size="sm" className="self-end" onClick={() => navigate(commPaths.compose({ type: "notice", title: summary.data!.action!.title, body: summary.data!.action!.body }))}>
              <FileText aria-hidden />
              {summary.data.action.label}
            </Button>
          )}
          <p className="text-2xs text-fg-muted">✨ A suggestion from the responses — review it before sharing.</p>
        </div>
      ) : (
        <p className="text-sm text-fg-muted">Pick a survey with responses.</p>
      )}
    </Card>
  );
}

/* ── Builder ──────────────────────────────────────────────────────────── */

const AUDIENCES: { value: Survey["audienceKind"]; label: string; rules: AudienceRule[] }[] = [
  { value: "parents", label: "Parents", rules: [{ kind: "role", role: "parents" }] },
  { value: "students", label: "Students", rules: [{ kind: "role", role: "students" }] },
  { value: "teachers", label: "Teachers", rules: [{ kind: "role", role: "teachers" }] },
  { value: "transport", label: "Transport users", rules: ["Route 1", "Route 2", "Route 3", "Route 4", "Route 5", "Route 6"].map((route) => ({ kind: "transport" as const, route })) },
];
const Q_TYPES: { value: QuestionType; label: string }[] = [
  { value: "rating", label: "Rating (1–5)" },
  { value: "choice", label: "Multiple choice" },
  { value: "text", label: "Text" },
];

function SurveyBuilder({ open, survey, onOpenChange }: { open: boolean; survey: Survey | null; onOpenChange: (o: boolean) => void }) {
  const now = useCommNow();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<Survey["audienceKind"]>("parents");
  const [anonymous, setAnonymous] = useState(false);
  const [closes, setCloses] = useState("");
  const [questions, setQuestions] = useState<SurveyQuestion[]>([]);
  const save = useSaveSurvey();
  useEffect(() => {
    if (!open) return;
    setTitle(survey?.title ?? "");
    setKind(survey?.audienceKind ?? "parents");
    setAnonymous(survey?.anonymous ?? false);
    setCloses(survey?.closesAt ?? addDays(now.slice(0, 10), 14));
    setQuestions(survey?.questions.map((q) => ({ ...q, options: q.options ? [...q.options] : undefined })) ?? [{ id: "q1", type: "rating", text: "" }]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, survey]);

  const update = (i: number, patch: Partial<SurveyQuestion>) => setQuestions((qs) => qs.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const submit = (publish: boolean) => {
    const a = AUDIENCES.find((x) => x.value === kind)!;
    save.mutate(
      { input: { title, audienceKind: kind, rules: a.rules, audienceLabel: a.label, anonymous, closesAt: closes, questions }, id: survey?.id ?? null, publish },
      { onSuccess: () => { toast.success(publish ? "Survey published. Invitations are going out." : "Draft saved."); onOpenChange(false); } },
    );
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={survey ? "Edit survey" : "New survey"}
      description="Rating, multiple-choice and text questions. Anonymous surveys never show who answered."
      widthClassName="max-w-2xl"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" shape="pill" onClick={() => submit(false)} loading={save.isPending}>
            Save draft
          </Button>
          <Button permission="communication.create" shape="pill" onClick={() => submit(true)} loading={save.isPending}>
            <Send aria-hidden />
            Publish
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <FormField label="Title" required>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Canteen Menu Poll" />
        </FormField>
        <FormField label="Who answers">
          <SegmentedControl ariaLabel="Audience" semantics="radio" variant="pills" size="sm" value={kind} onChange={(v) => setKind(v as Survey["audienceKind"])} options={AUDIENCES.map((a) => ({ value: a.value, label: a.label }))} />
        </FormField>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Closes on" required>
            <DateInput value={closes} min={now.slice(0, 10)} onChange={(e) => setCloses(e.target.value)} />
          </FormField>
          <FormField label="Anonymous">
            <label className="flex h-10 items-center gap-2 text-sm text-fg">
              <Switch checked={anonymous} onCheckedChange={setAnonymous} aria-label="Anonymous answers" />
              Don't record who answered
            </label>
          </FormField>
        </div>
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-fg">Questions</legend>
          {questions.map((q, i) => (
            <div key={q.id} className="space-y-2 rounded-tile border border-border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-fg-muted">Q{i + 1}</span>
                <Dropdown
                  label="Question type"
                  value={q.type}
                  onSelect={(v) => update(i, { type: v as QuestionType, options: v === "choice" ? (q.options ?? ["", ""]) : undefined })}
                  items={Q_TYPES}
                  trigger={
                    <Button variant="outline" size="sm" shape="pill">
                      {Q_TYPES.find((t) => t.value === q.type)?.label}
                    </Button>
                  }
                />
                <Button variant="ghost" size="icon" className="ml-auto" aria-label={`Remove question ${i + 1}`} disabled={questions.length === 1} onClick={() => setQuestions((qs) => qs.filter((_, j) => j !== i))}>
                  <Trash2 aria-hidden />
                </Button>
              </div>
              <Input value={q.text} onChange={(e) => update(i, { text: e.target.value })} placeholder="Question text" aria-label={`Question ${i + 1} text`} />
              {q.type === "choice" && (
                <div className="space-y-1.5 pl-4">
                  {(q.options ?? []).map((o, k) => (
                    <div key={k} className="flex gap-2">
                      <Input value={o} onChange={(e) => update(i, { options: (q.options ?? []).map((x, m) => (m === k ? e.target.value : x)) })} placeholder={`Option ${k + 1}`} aria-label={`Question ${i + 1} option ${k + 1}`} />
                      <Button variant="ghost" size="icon" aria-label={`Remove option ${k + 1}`} disabled={(q.options?.length ?? 0) <= 2} onClick={() => update(i, { options: (q.options ?? []).filter((_, m) => m !== k) })}>
                        <Trash2 aria-hidden />
                      </Button>
                    </div>
                  ))}
                  <Button variant="link" size="sm" onClick={() => update(i, { options: [...(q.options ?? []), ""] })}>
                    + Add option
                  </Button>
                </div>
              )}
            </div>
          ))}
          <Button variant="outline-primary" shape="pill" size="sm" onClick={() => setQuestions((qs) => [...qs, { id: `q${Date.now()}`, type: "rating", text: "" }])}>
            <Plus aria-hidden />
            Add question
          </Button>
        </fieldset>
      </div>
    </Drawer>
  );
}
