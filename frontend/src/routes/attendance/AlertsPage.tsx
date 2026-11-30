import { useEffect, useState } from "react";
import { Mail, Send } from "lucide-react";

import {
  AlertsKpis,
  AtRiskCard,
  AutomationRulesCard,
  FollowUpQueueCard,
  FollowUpSuggestionsCard,
  SendMessageDialog,
  TemplatesDrawer,
} from "@/components/attendance/alerts/AlertsWidgets";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { useUrlState } from "@/hooks/useUrlState";

const AT_RISK_ID = "at-risk";
const HIGHLIGHT_MS = 3000;

/** Attendance › Alerts & Follow-ups (design image 5). `?tab=at-risk` jumps to the at-risk students. */
export function AlertsPage() {
  const [state] = useUrlState({ tab: "" });
  const [templates, setTemplates] = useState(false);
  const [composing, setComposing] = useState(false);
  const [highlight, setHighlight] = useState(false);

  useEffect(() => {
    if (state.tab !== "at-risk") return;
    // Wait a frame for the card to mount, then bring it into view.
    const raf = requestAnimationFrame(() => document.getElementById(AT_RISK_ID)?.scrollIntoView({ behavior: "smooth", block: "start" }));
    setHighlight(true);
    const t = window.setTimeout(() => setHighlight(false), HIGHLIGHT_MS);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
  }, [state.tab]);

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Attendance", to: "/attendance" }, { label: "Alerts" }]}
        title="Alerts & Follow-ups"
        description="Parents and teachers are notified automatically — track every follow-up here."
        actions={
          <>
            <Button variant="outline-primary" size="lg" shape="pill" onClick={() => setTemplates(true)}>
              <Mail aria-hidden />
              Notification Templates
            </Button>
            <Button permission="attendance.create" size="lg" shape="pill" onClick={() => setComposing(true)}>
              <Send aria-hidden />
              Send Message
            </Button>
          </>
        }
      />

      <Stagger className="space-y-grid">
        <AlertsKpis />
        <div className="grid gap-grid xl:grid-cols-form-aside">
          <StaggerItem className="min-w-0">
            <FollowUpQueueCard />
          </StaggerItem>
          <StaggerItem>
            <AutomationRulesCard />
          </StaggerItem>
        </div>
        <div className="grid gap-grid xl:grid-cols-dash-9-7">
          <StaggerItem className="min-w-0">
            <AtRiskCard id={AT_RISK_ID} highlighted={highlight} />
          </StaggerItem>
          <StaggerItem>
            <FollowUpSuggestionsCard />
          </StaggerItem>
        </div>
      </Stagger>

      <TemplatesDrawer open={templates} onOpenChange={setTemplates} />
      <SendMessageDialog open={composing} onOpenChange={setComposing} />
    </div>
  );
}
