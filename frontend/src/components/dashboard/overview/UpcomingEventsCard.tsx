import { CalendarPlus, CalendarRange, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { EVENT_TONE } from "@/components/dashboard/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Timeline, TimelineSkeleton } from "@/components/ui/Timeline";
import { useUpcomingEvents } from "@/hooks/dashboard/useDashboard";
import { dateTileParts, formatTime } from "@/lib/format";

/** Next events on a timeline, each with a date tile. */
export function UpcomingEventsCard() {
  const navigate = useNavigate();
  const query = useUpcomingEvents();
  return (
    <Card
      title="Upcoming Events"
      icon={CalendarRange}
      className="h-full"
      actions={
        <Button permission="communication.create" variant="soft" size="xs" shape="pill" onClick={() => navigate("/notices/new")} className="h-6 gap-0.5 px-2" aria-label="New event">
          <Plus aria-hidden />
          New
        </Button>
      }
    >
      <AsyncContent
        query={query}
        compact
        skeleton={<TimelineSkeleton rows={3} aside />}
        empty={{ title: "No upcoming events", icon: CalendarPlus }}
      >
        {(events) => (
          <Timeline
            items={events.map((e) => {
              const { day, month } = dateTileParts(e.startsAt);
              return {
                id: e.id,
                tone: EVENT_TONE[e.tone],
                title: e.title,
                description: `${formatTime(e.startsAt, { pad: false })} – ${e.location}`,
                aside: (
                  <span className="flex h-14 w-12 flex-col items-center justify-center rounded-tile bg-info-soft text-fg">
                    <span className="text-xl font-semibold leading-none">{day}</span>
                    <span className="mt-1 text-2xs font-medium text-fg-muted">{month}</span>
                  </span>
                ),
              };
            })}
          />
        )}
      </AsyncContent>
    </Card>
  );
}
