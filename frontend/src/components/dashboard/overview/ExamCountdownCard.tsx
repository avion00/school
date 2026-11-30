import { BellRing, CalendarDays, FileText } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { AsyncContent } from "@/components/ui/AsyncContent";
import { Card } from "@/components/ui/card";
import { CountdownCard, CountdownCardSkeleton } from "@/components/ui/CountdownCard";
import { IconButton } from "@/components/ui/icon-button";
import { useNextExam } from "@/hooks/dashboard/useDashboard";

/** Live countdown to the next exam session. */
export function ExamCountdownCard() {
  const navigate = useNavigate();
  const query = useNextExam();
  return (
    <AsyncContent
      query={query}
      compact
      skeleton={<CountdownCardSkeleton />}
      frame={(node) => <Card className="h-full p-card">{node}</Card>}
      empty={{ title: "No exams scheduled", icon: CalendarDays }}
    >
      {(exam) => (
        <CountdownCard
          title={exam.title}
          icon={FileText}
          target={exam.startsAt}
          actions={
            <>
              <IconButton icon={CalendarDays} label="Open exam schedule" variant="glass" size="lg" onClick={() => navigate("/exams/schedule")} />
              <IconButton
                icon={BellRing}
                label="Remind me"
                variant="glass"
                size="lg"
                onClick={() => toast.success(`We'll remind you a day before ${exam.title}.`)}
              />
            </>
          }
        />
      )}
    </AsyncContent>
  );
}
