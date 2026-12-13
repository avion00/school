import { useMemo, useState } from "react";
import { useFeature } from "@/hooks/useFeature";
import { Plus, Settings } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { AIInsightCard, type AIInsightItem } from "@/components/ai/AIInsightCard";
import { commPaths } from "@/components/communication/meta";
import { PageHeader } from "@/components/layout/PageHeader";
import { MeetingDetailsDrawer } from "@/components/parents/meetings/MeetingDetailsDrawer";
import { MeetingSettingsDrawer } from "@/components/parents/meetings/MeetingSettingsDrawer";
import { FollowUpsCard, PtmCard, RequestsCard, ScheduleCard } from "@/components/parents/meetings/MeetingsWidgets";
import { ScheduleMeetingDrawer, type ScheduleDefaults } from "@/components/parents/meetings/ScheduleMeetingDrawer";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { useMeetingList, useMeetingsOverview, useMeetingWrite } from "@/hooks/parents/useMeetings";
import { useFormat } from "@/hooks/useFormat";
import { useUrlState } from "@/hooks/useUrlState";
import { ACCESS_TODAY } from "@/services/accessSession";
import { meetingsService } from "@/services/meetingsService";
import type { AssistantSuggestion } from "@/types/meetings";

const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/** Parents › Meetings: parent-teacher meetings, appointments and online calls in one place. */
export function MeetingsPage() {
  const format = useFormat();
  const parentApp = useFeature("parent-app-meetings");
  const navigate = useNavigate();
  const [state, update] = useUrlState({ range: "day", date: ACCESS_TODAY, m: "", settings: "" });
  const range = state.range === "week" ? "week" : "day";
  const overview = useMeetingsOverview();
  const list = useMeetingList(range, state.date);
  const week = useMeetingList("week", state.date);
  const [scheduling, setScheduling] = useState<ScheduleDefaults | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const confirm = useMeetingWrite(meetingsService.confirmRequest);
  const complete = useMeetingWrite(meetingsService.completeFollowUp);
  const remind = useMeetingWrite(meetingsService.remind);
  const o = overview.data;
  const now = o?.now ?? `${ACCESS_TODAY}T00:00`;

  const assistantItems = useMemo<AIInsightItem[]>(
    () =>
      (o?.assistant ?? []).map((s: AssistantSuggestion) => ({
        id: s.id,
        text: s.text,
        actionLabel: s.kind === "schedule" ? "Schedule" : s.kind === "remind" ? "Remind" : "Use",
        doneLabel: s.kind === "remind" ? "Sent" : s.kind === "best-time" ? "Set" : "Opened",
        onAction: async () => {
          if (s.kind === "schedule") setScheduling({ parentId: s.parentId, studentId: s.studentId, purpose: "attendance" });
          else if (s.kind === "best-time") setScheduling({ prefer: s.start });
          else {
            const n = await remind.mutateAsync(s.meetingIds ?? []);
            toast.success(`Reminder sent to ${n} parent${n === 1 ? "" : "s"}`, { description: "By app and SMS, asking them to confirm." });
          }
        },
      })),
    [o?.assistant, remind],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        title="Meetings"
        description={parentApp ? "Parent-teacher meetings, appointments and online calls in one place. Parents can also book from their app (early access)." : "Parent-teacher meetings, appointments and online calls in one place."}
        breadcrumbs={[{ label: "Parents", to: "/parents" }, { label: "Meetings" }]}
        actions={
          <>
            <Button variant="outline" size="lg" shape="pill" onClick={() => update({ settings: "1" })}>
              <Settings aria-hidden />
              Settings
            </Button>
            <Button size="lg" shape="pill" onClick={() => setScheduling({})}>
              <Plus aria-hidden />
              Schedule Meeting
            </Button>
          </>
        }
      />

      <Stagger className="space-y-grid">
        <AsyncContent
          query={overview}
          skeleton={
            <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 4 }, (_, i) => (
                <KpiCardSkeleton key={i} />
              ))}
            </div>
          }
          frame={(n) => <Card className="p-card">{n}</Card>}
        >
          {(d) => (
            <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
              <StaggerItem>
                <KpiCard
                  highlighted
                  label="Today"
                  value={d.kpis.today}
                  unit="meetings"
                  format={format.number}
                  footer={
                    <span className="inline-flex rounded-pill bg-primary-foreground/15 px-3 py-1 text-xs font-medium text-primary-foreground">
                      {d.kpis.todayOnline} online · {d.kpis.todayInPerson} in person
                    </span>
                  }
                />
              </StaggerItem>
              <StaggerItem>
                <KpiCard label="This Week" value={d.kpis.week} format={format.number} sparkline={d.kpis.weekSeries} sparklineArea footer={<p className="text-body text-fg-muted">meetings, Sun–Sat</p>} />
              </StaggerItem>
              <StaggerItem>
                <KpiCard
                  label="Requests Waiting"
                  value={d.kpis.requests}
                  format={format.number}
                  footer={
                    d.kpis.requests ? (
                      <button type="button" onClick={() => document.getElementById("meeting-requests")?.scrollIntoView({ behavior: "smooth", block: "center" })}>
                        <StatusChip tone="warning">Review</StatusChip>
                      </button>
                    ) : (
                      <p className="text-body text-fg-muted">Nothing waiting</p>
                    )
                  }
                />
              </StaggerItem>
              <StaggerItem>
                <KpiCard
                  label="Attendance Rate"
                  value={`${d.kpis.attendanceRate}%`}
                  trend={{ value: `${Math.abs(d.kpis.attendanceDelta)}%`, direction: d.kpis.attendanceDelta >= 0 ? "up" : "down", suffix: "vs last month", positive: "up" }}
                />
              </StaggerItem>
            </div>
          )}
        </AsyncContent>

        <div className="grid gap-grid xl:grid-cols-[minmax(0,1fr)_22rem]">
          <StaggerItem>
            <ScheduleCard
              range={range}
              date={state.date}
              today={o?.today ?? ACCESS_TODAY}
              now={now}
              rows={list.data ?? []}
              weekRows={week.data ?? []}
              loading={list.isPending}
              error={list.isError ? { onRetry: () => void list.refetch() } : undefined}
              onRange={(r) => update({ range: r })}
              onDate={(date) => update({ date })}
              onOpen={(m) => update({ m })}
              onSchedule={() => setScheduling({})}
            />
          </StaggerItem>
          <StaggerItem>
            <AIInsightCard
              title="Meeting Assistant"
              items={assistantItems}
              loading={overview.isPending}
              error={overview.isError ? { onRetry: () => void overview.refetch() } : undefined}
              emptyText="No suggestions right now."
              headerAction={<span className="sr-only">AI suggestions</span>}
            >
              <p className="text-xs text-fg-muted">Suggestions only — you decide.</p>
            </AIInsightCard>
          </StaggerItem>
        </div>

        <div className="grid gap-grid lg:grid-cols-3">
          <StaggerItem>
            {o ? <PtmCard ptm={o.ptm} onOpen={() => navigate(commPaths.calendar({ event: o.ptm?.eventId, date: o.ptm?.date }))} /> : <Skeleton className="h-56 rounded-card" />}
          </StaggerItem>
          <StaggerItem>
            <div id="meeting-requests" className="h-full">
              {o ? (
                <RequestsCard
                  rows={o.requests}
                  busyId={confirming}
                  onOpen={(m) => update({ m })}
                  onConfirm={(id) => {
                    setConfirming(id);
                    confirm.mutate(id, {
                      onSuccess: () => toast.success("Meeting confirmed", { description: "The parent was told, with the link if it's online." }),
                      onError: (e) => toast.error(errorText(e, "Couldn't confirm.")),
                      onSettled: () => setConfirming(null),
                    });
                  }}
                />
              ) : (
                <Skeleton className="h-56 rounded-card" />
              )}
            </div>
          </StaggerItem>
          <StaggerItem>
            {o ? (
              <FollowUpsCard
                items={o.followUps}
                today={o.today}
                onComplete={(id) =>
                  complete.mutate(id, {
                    onSuccess: () => toast.success("Follow-up done"),
                    onError: (e) => toast.error(errorText(e, "Couldn't update.")),
                  })
                }
              />
            ) : (
              <Skeleton className="h-56 rounded-card" />
            )}
          </StaggerItem>
        </div>
      </Stagger>

      <ScheduleMeetingDrawer open={scheduling !== null} defaults={scheduling ?? {}} onClose={() => setScheduling(null)} onCreated={(id) => update({ m: id })} />
      <MeetingDetailsDrawer id={state.m || null} now={now} onClose={() => update({ m: "" })} />
      <MeetingSettingsDrawer open={state.settings === "1"} onClose={() => update({ settings: "" })} />
    </div>
  );
}
