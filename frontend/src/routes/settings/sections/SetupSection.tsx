import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CalendarPlus, PartyPopper, Rocket } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { ChecklistProgress } from "@/components/settings/module/ChecklistProgress";
import { SectionHeading } from "@/components/settings/module/SectionHeading";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { ErrorState } from "@/components/ui/EmptyState";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { useSetting, useSettingsVersion } from "@/hooks/settings/useSettings";
import { useFormat } from "@/hooks/useFormat";
import { currentYear, yearEndStatus } from "@/lib/settings/academicYear";
import { accessNow } from "@/services/accessSession";
import { setupService } from "@/services/setupService";

/** School › Setup Checklist. */
export function SetupSection() {
  const version = useSettingsVersion();
  const query = useQuery({ queryKey: ["settings", "setup", version], queryFn: setupService.getStatus, placeholderData: (previous) => previous });
  const years = useSetting("academic.years");
  const rollover = useSetting("academic.rollover");
  const format = useFormat();
  const year = currentYear(years);
  const ending = yearEndStatus(years, accessNow());
  const prepared = !!year && !!rollover[year.id]?.finishedAt;
  const [view, setView] = useState<"school" | "year">(prepared ? "year" : "school");
  const [asking, setAsking] = useState(false);
  const confirm = useMutation({ mutationFn: setupService.confirmRegional, onSuccess: () => toast.success("Regional settings confirmed.") });
  const goLive = useMutation({
    mutationFn: setupService.goLive,
    onSuccess: () => {
      setAsking(false);
      toast.success("Congratulations — your school is live! 🎉", { description: "Staff, students and parents can now use the system.", icon: <PartyPopper aria-hidden className="h-4 w-4" /> });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const status = query.data;
  return (
    <>
      <SectionHeading section="setup" actions={status?.live ? <StatusChip tone="success" size="md" dot>School is live</StatusChip> : undefined} />
      {ending.due && ending.year && (
        <Callout
          tone="warning"
          icon={CalendarPlus}
          title="Prepare new year"
          actions={
            <Button asChild size="sm" shape="pill">
              <Link to="/settings/academic?rollover=1">Open the rollover wizard</Link>
            </Button>
          }
        >
          {ending.year.name} {ending.daysLeft! < 0 ? "has ended" : `ends in ${ending.daysLeft} days`} ({format.date(ending.year.end)}).
        </Callout>
      )}
      {query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} retrying={query.isRefetching} />
      ) : !status ? (
        <PageSkeleton variant="form" />
      ) : (
        <>
          <SegmentedControl
            semantics="radio"
            ariaLabel="Which checklist"
            value={view}
            onChange={setView}
            options={[
              { value: "school", label: "School setup" },
              { value: "year", label: `New year (${year?.name ?? "—"})` },
            ]}
          />
          <ChecklistProgress
            key={view}
            title={view === "school" ? "School setup" : `Getting ${year?.name ?? "the new year"} ready`}
            subtitle={view === "school" ? "Worked out from the records in each module" : "The steps repeated every academic year"}
            steps={status.steps
              .filter((s) => view === "school" || s.yearly)
              .map((s) => ({ ...s, onConfirm: s.confirm ? () => confirm.mutate() : undefined, confirming: confirm.isPending }))}
          />
          {view === "school" && (
            <div data-setting="setup.live" className="setting-row relative">
              <Card title="Go live" icon={Rocket}>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <p className="max-w-xl text-sm text-fg-muted">
                    {status.live ? "The school is marked as live." : status.readyToGoLive ? "Everything required is ready. Going live marks the school as in daily use." : `Finish ${status.required - status.done} more required ${status.required - status.done === 1 ? "step" : "steps"} first.`}
                  </p>
                  <Button shape="pill" size="lg" disabled={status.live || !status.readyToGoLive} onClick={() => setAsking(true)}>
                    <Rocket aria-hidden />
                    {status.live ? "Live" : "Go live"}
                  </Button>
                </div>
              </Card>
            </div>
          )}
          <ConfirmDialog open={asking} onOpenChange={setAsking} icon={Rocket} title="Go live?" description="The school will be marked as live. This is recorded in Change History." confirmLabel="Go live" loading={goLive.isPending} onConfirm={() => goLive.mutate()} />
        </>
      )}
    </>
  );
}
