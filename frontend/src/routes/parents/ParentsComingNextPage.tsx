import { Sparkles } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";

const TITLES: Record<string, { title: string; text: string }> = {
  links: { title: "Links & Duplicates", text: "Approve parents asking to be linked to a child and merge duplicate records." },
};

/** Parents pages built in the next parts. */
export function ParentsComingNextPage() {
  const { pathname } = useLocation();
  const key = pathname.split("/")[2] ?? "";
  const page = TITLES[key] ?? { title: "Parent profile", text: "The full parent profile and form are coming next. Open a parent from the list for a quick view." };
  return (
    <div className="space-y-6">
      <PageHeader size="display" title={page.title} description={page.text} />
      <Card>
        <EmptyState
          icon={Sparkles}
          title="Coming next"
          description="This part of Parents is being built. Everything else in Parents works today."
          action={
            <Button asChild variant="outline" shape="pill">
              <Link to="/parents/list">Open all parents</Link>
            </Button>
          }
        />
      </Card>
    </div>
  );
}
