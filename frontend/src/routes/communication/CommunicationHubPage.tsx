import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Plus, Siren } from "lucide-react";

import { CommPage } from "@/components/communication/CommPage";
import { SystemAlertList } from "@/components/settings/module/SystemAlertList";
import { PlanLimitWarning } from "@/components/tenancy/TenantNotices";
import { useCredits } from "@/hooks/communication/useCommunication";
import { EmergencyAlertDialog } from "@/components/communication/EmergencyAlertDialog";
import { AutomationTodayCard, FunnelCard, HubKpis, InboxPreviewCard, QuickActions, RecentNoticesCard, UpcomingCard } from "@/components/communication/hub/HubWidgets";
import { commPaths } from "@/components/communication/meta";
import { Button } from "@/components/ui/button";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";

/** Communication › Overview: what went out, what came in, and what is coming up. */
export function CommunicationHubPage() {
  const [emergency, setEmergency] = useState(false);
  const credits = useCredits().data?.balance;
  return (
    <CommPage
      crumbs={[{ label: "Overview" }]}
      title="Communication"
      description="Write once — the right people get it, on the right channel, in their language."
      actions={
        <>
          <Button variant="outline" shape="pill" size="lg" className="border-danger/40 text-danger hover:bg-danger-soft" onClick={() => setEmergency(true)}>
            <Siren aria-hidden />
            Emergency Alert
          </Button>
          <Button asChild variant="outline-primary" shape="pill" size="lg">
            <Link to={commPaths.calendar()}>
              <CalendarDays aria-hidden />
              Calendar
            </Link>
          </Button>
          <Button asChild shape="pill" size="lg">
            <Link to={commPaths.compose({ type: "message" })}>
              <Plus aria-hidden />
              New Message
            </Link>
          </Button>
        </>
      }
    >
      {/* Failing gateways and low SMS credits (Settings). */}
      <PlanLimitWarning kind="smsPerMonth" />
      <SystemAlertList smsCredits={credits} />
      <Stagger className="space-y-grid">
        <StaggerItem>
          <HubKpis />
        </StaggerItem>
        <div className="grid gap-grid xl:grid-cols-2">
          <StaggerItem>
            <FunnelCard />
          </StaggerItem>
          <StaggerItem>
            <InboxPreviewCard />
          </StaggerItem>
        </div>
        <div className="grid gap-grid lg:grid-cols-2 xl:grid-cols-dash-4-3-3">
          <StaggerItem>
            <RecentNoticesCard />
          </StaggerItem>
          <StaggerItem>
            <UpcomingCard />
          </StaggerItem>
          <StaggerItem className="lg:col-span-2 xl:col-span-1">
            <AutomationTodayCard />
          </StaggerItem>
        </div>
        <StaggerItem>
          <QuickActions />
        </StaggerItem>
      </Stagger>
      <EmergencyAlertDialog open={emergency} onOpenChange={setEmergency} />
    </CommPage>
  );
}
