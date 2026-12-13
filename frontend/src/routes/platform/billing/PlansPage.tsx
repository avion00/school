/** Plans & Billing › Plans: what SchoolOS sells, as pricing cards. */
import { useState } from "react";
import { Layers, Plus, Puzzle } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { AddOnsDrawer } from "@/components/platform/billing/AddOnsDrawer";
import { BillingPage } from "@/components/platform/billing/BillingPage";
import { PlanCard } from "@/components/platform/billing/PlanCard";
import { billingPaths } from "@/components/platform/billing/meta";
import { usePlatformCan } from "@/components/platform/usePlatformCan";
import { useBillingPlans } from "@/hooks/useBilling";

export function PlansPage() {
  const query = useBillingPlans();
  const canManage = usePlatformCan("platform.plans.manage");
  const [addOns, setAddOns] = useState(false);
  const [show, setShow] = useState<"current" | "archived">("current");
  const all = query.data ?? [];
  const list = all.filter(({ plan }) => (show === "archived" ? plan.status === "archived" : plan.status !== "archived"));
  const archived = all.filter(({ plan }) => plan.status === "archived").length;

  return (
    <BillingPage
      title="Plans"
      description="What you sell — modules, limits and prices."
      actions={
        <>
          <Button variant="outline" shape="pill" size="lg" onClick={() => setAddOns(true)}>
            <Puzzle aria-hidden />
            Add-ons
          </Button>
          {canManage && (
            <Button asChild shape="pill" size="lg">
              <Link to={billingPaths.newPlan()}>
                <Plus aria-hidden />
                New Plan
              </Link>
            </Button>
          )}
        </>
      }
    >
      {archived > 0 && (
        <SegmentedControl
          ariaLabel="Which plans"
          size="xs"
          value={show}
          onChange={(v) => setShow(v as "current" | "archived")}
          options={[
            { value: "current", label: "On sale and hidden", count: all.length - archived },
            { value: "archived", label: "Archived", count: archived },
          ]}
        />
      )}
      {query.isPending ? (
        <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-[34rem] rounded-card" />
          ))}
        </div>
      ) : list.length ? (
        <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
          {list.map(({ plan, subscribers }) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              subscribers={subscribers}
              footer={
                <Button asChild size="sm" variant={canManage ? "outline-primary" : "ghost"} shape="pill">
                  <Link to={billingPaths.plan(plan.id)}>{canManage ? "Edit plan" : "View plan"}</Link>
                </Button>
              }
            />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState icon={Layers} title={show === "archived" ? "No archived plans" : "No plans yet"} />
        </Card>
      )}
      <AddOnsDrawer open={addOns} onOpenChange={setAddOns} />
    </BillingPage>
  );
}
