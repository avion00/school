import { useState } from "react";
import { CalendarDays, CalendarOff, Eye, Pencil } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { SUBJECT_ICON } from "@/components/dashboard/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { CalendarStrip } from "@/components/ui/CalendarStrip";
import { Card, CardMenu } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { useExamSchedule } from "@/hooks/dashboard/useDashboard";
import { isoDay, parseIsoDay, weekOf } from "@/lib/dates";
import { formatTimeRange } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ExamAccent } from "@/types/dashboard";

const ACCENT: Record<ExamAccent, string> = {
  yellow: "bg-accent-yellow text-accent-yellow-foreground",
  pink: "bg-accent-pink text-accent-pink-foreground",
  brand: "bg-primary-soft text-primary-dark",
};

/** This week's exam papers: pick a day on the strip to see its papers. */
export function ExamScheduleCard() {
  const navigate = useNavigate();
  const [selected, setSelected] = useState(() => isoDay(new Date()));
  const days = weekOf(parseIsoDay(selected));
  const query = useExamSchedule(isoDay(days[0]));

  return (
    <Card title="Exam Schedule" icon={CalendarDays} iconStyle="tile" className="h-full">
      <CalendarStrip
        days={days}
        selected={selected}
        onSelect={setSelected}
        markedDays={(query.data ?? []).map((s) => isoDay(new Date(s.startsAt)))}
      />
      <div className="mt-3">
        <AsyncContent
          query={query}
          compact
          skeleton={
            <div className="space-y-2">
              <Skeleton className="h-14 w-full rounded-tile" />
              <Skeleton className="h-14 w-full rounded-tile" />
            </div>
          }
          empty={{ title: "No exams this week", icon: CalendarOff }}
        >
          {(slots) => {
            const today = slots.filter((s) => isoDay(new Date(s.startsAt)) === selected);
            if (today.length === 0) return <EmptyState compact icon={CalendarOff} title="No exams on this day" />;
            return (
              <ul className="space-y-2">
                {today.map((s) => {
                  const Icon = SUBJECT_ICON[s.subject];
                  return (
                    <li key={s.id} className={cn("flex items-center gap-3 rounded-tile px-3 py-2.5", ACCENT[s.accent])}>
                      <Icon className="h-6 w-6 shrink-0" strokeWidth={1.75} aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{s.title}</p>
                        <p className="text-xs opacity-80">{formatTimeRange(s.startsAt, s.endsAt)}</p>
                      </div>
                      <CardMenu
                        label={`Options for ${s.title}`}
                        items={[
                          { label: "View schedule", icon: Eye, onSelect: () => navigate("/exams/schedule") },
                          { label: "Edit paper", icon: Pencil, onSelect: () => navigate("/exams/schedule") },
                        ]}
                      />
                    </li>
                  );
                })}
              </ul>
            );
          }}
        </AsyncContent>
      </div>
    </Card>
  );
}
