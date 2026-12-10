import { MessageSquare, Plus, Upload } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { commPaths } from "@/components/communication/meta";
import { PageHeader } from "@/components/layout/PageHeader";
import {
  AdoptionCard,
  EngagementCard,
  FamiliesCard,
  LanguageCard,
  ParentAttentionCard,
  ParentKpis,
  UpcomingCard,
} from "@/components/parents/overview/OverviewWidgets";
import { Button } from "@/components/ui/button";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { useExportParents, useParentsOverview } from "@/hooks/parents/useParents";

/** Parents › Overview: every family, how reachable they are and what needs attention. */
export function ParentsOverviewPage() {
  const navigate = useNavigate();
  const overview = useParentsOverview();
  const exporter = useExportParents();

  const exportAll = async () => {
    const rows = await exporter.mutateAsync({ q: {} });
    toast.success(`Parent list exported (${rows.length.toLocaleString()} parents).`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        title="Parents"
        description="Every family connected to your school — contacts, engagement and what needs attention."
        actions={
          <>
            <Button permission="parents.export" variant="outline" size="lg" shape="pill" onClick={() => void exportAll()} disabled={exporter.isPending}>
              <Upload aria-hidden />
              Export
            </Button>
            <Button permission="communication.create" variant="outline" size="lg" shape="pill" onClick={() => navigate(commPaths.compose({ to: "all-parents" }))}>
              <MessageSquare aria-hidden />
              Send Message
            </Button>
            <Button permission="parents.create" size="lg" shape="pill" onClick={() => navigate("/parents/new")}>
              <Plus aria-hidden />
              Add Parent
            </Button>
          </>
        }
      />

      <Stagger className="space-y-grid">
        <ParentKpis query={overview} />

        <div className="grid gap-grid xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <StaggerItem>
            <EngagementCard query={overview} />
          </StaggerItem>
          <StaggerItem>
            <ParentAttentionCard query={overview} />
          </StaggerItem>
        </div>

        <div className="grid gap-grid md:grid-cols-2 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <StaggerItem className="md:col-span-2 xl:col-span-1">
            <AdoptionCard query={overview} />
          </StaggerItem>
          <StaggerItem>
            <LanguageCard query={overview} />
          </StaggerItem>
          <StaggerItem>
            <UpcomingCard query={overview} />
          </StaggerItem>
        </div>

        <div className="grid gap-grid lg:grid-cols-2">
          <StaggerItem>
            <FamiliesCard query={overview} kind="most" />
          </StaggerItem>
          <StaggerItem>
            <FamiliesCard query={overview} kind="least" />
          </StaggerItem>
        </div>
      </Stagger>
    </div>
  );
}
