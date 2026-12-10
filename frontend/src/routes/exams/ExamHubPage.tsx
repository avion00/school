import { useState } from "react";
import { CalendarDays, Plus } from "lucide-react";
import { Link } from "react-router-dom";

import { usePermissions } from "@/components/access/useAccess";
import { Can } from "@/components/access/Can";
import { ExamPage } from "@/components/exams/ExamPage";
import {
  ExamAiCard,
  ExamCalendarDrawer,
  HubKpis,
  HubSkeleton,
  LifecycleCard,
  NeedsActionCard,
  PerformanceCard,
  TimelineCard,
  UpcomingTestsCard,
} from "@/components/exams/hub/HubWidgets";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { useExamAiSummary, useExamHub, useExamReference } from "@/hooks/exams/useExams";
import { useUrlState } from "@/hooks/useUrlState";
import { examService } from "@/services/examService";

/** Exams › Overview (design image 1). */
export function ExamHubPage() {
  const schoolWide = usePermissions().access.scopes.exams.all;
  const [url, setUrl] = useUrlState({ session: "" });
  const ref = useExamReference();
  const hub = useExamHub(url.session || undefined);
  // Asked for with the page's data, so the AI card doesn't start loading a second time round.
  useExamAiSummary();
  const [calendarOpen, setCalendarOpen] = useState(false);
  const today = examService.today();
  const session = hub.data?.session;

  return (
    <ExamPage
      title="Examinations"
      description={session ? `Academic session ${session.name} · every exam, from planning to published results.` : "Every exam, from planning to published results."}
      crumbs={[{ label: "Overview" }]}
      actions={
        <>
          <PremiumSelect
            aria-label="Session"
            size="pill"
            className="w-36"
            value={url.session || session?.id || ""}
            onChange={(v) => setUrl({ session: v === ref.data?.sessions.find((s) => s.current)?.id ? "" : v })}
            options={(ref.data?.sessions ?? []).map((s) => ({ value: s.id, label: s.name }))}
          />
          <Button variant="outline" size="lg" shape="pill" onClick={() => setCalendarOpen(true)}>
            <CalendarDays aria-hidden />
            Exam Calendar
          </Button>
          <Can permission="exams.edit" level="school">
            <Button asChild size="lg" shape="pill">
              <Link to="/exams/new">
                <Plus aria-hidden />
                Create Exam
              </Link>
            </Button>
          </Can>
        </>
      }
    >
      {hub.isPending ? (
        <HubSkeleton />
      ) : hub.isError ? (
        <Card className="p-card">
          <ErrorState onRetry={() => void hub.refetch()} />
        </Card>
      ) : !hub.data || (!hub.data.counts.terminal && !hub.data.current) ? (
        <Card className="p-card">
          <EmptyState
            icon={CalendarDays}
            title="No exams in this session yet"
            description="Create your first exam — classes, subjects and paper setters fill in from your class setup."
            action={
              <Can permission="exams.edit" level="school">
                <Button asChild shape="pill">
                  <Link to="/exams/new">Create your first exam</Link>
                </Button>
              </Can>
            }
          />
        </Card>
      ) : (
        <Stagger className="space-y-grid">
          <HubKpis hub={hub.data} />
          <StaggerItem>
            <LifecycleCard hub={hub.data} />
          </StaggerItem>
          <div className="grid gap-grid min-[1360px]:grid-cols-[minmax(0,5fr)_minmax(0,2fr)]">
            <StaggerItem className="min-w-0">
              <TimelineCard hub={hub.data} today={today} />
            </StaggerItem>
            <StaggerItem className="min-w-0">
              <NeedsActionCard hub={hub.data} />
            </StaggerItem>
          </div>
          <div className="grid gap-grid md:grid-cols-2 min-[1360px]:grid-cols-[minmax(0,38fr)_minmax(0,45fr)_minmax(0,40fr)]">
            <StaggerItem className="min-w-0">
              <PerformanceCard hub={hub.data} />
            </StaggerItem>
            <StaggerItem className="min-w-0">
              <UpcomingTestsCard hub={hub.data} />
            </StaggerItem>
            {schoolWide && (
              <StaggerItem className="min-w-0 md:col-span-2 min-[1360px]:col-span-1">
                <ExamAiCard />
              </StaggerItem>
            )}
          </div>
        </Stagger>
      )}

      <ExamCalendarDrawer open={calendarOpen} onOpenChange={setCalendarOpen} today={today} />
    </ExamPage>
  );
}
