/**
 * The frame every Plans & Billing page shares: the header, the in-page sub-nav
 * (one sidebar item, many pages) and the "no access" state.
 */
import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";

import type { Crumb } from "@/components/layout/Breadcrumbs";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { usePlatformCan } from "@/components/platform/usePlatformCan";
import { BILLING_TABS, billingTabOf } from "@/components/platform/billing/meta";

export function BillingPage({
  title,
  description,
  actions,
  crumbs,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** Detail pages: breadcrumbs instead of the sub-nav. */
  crumbs?: Crumb[];
  children: ReactNode;
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const canView = usePlatformCan("platform.billing.view");
  if (!canView) {
    return (
      <div className="space-y-grid">
        <PageHeader title="Plans & Billing" />
        <Card>
          <EmptyState icon={Lock} title="You don't have access to billing" description="Ask a Platform Super Admin for the billing role." />
        </Card>
      </div>
    );
  }
  return (
    <div className="space-y-grid">
      <PageHeader className="relative z-20" title={title} description={description} descriptionBelow actions={actions} breadcrumbs={crumbs} />
      {!crumbs && (
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <SegmentedControl
            ariaLabel="Plans & Billing"
            size="sm"
            variant="surface"
            value={billingTabOf(pathname)}
            onChange={(v) => navigate(BILLING_TABS.find((t) => t.value === v)!.to)}
            options={BILLING_TABS.map(({ value, label }) => ({ value, label }))}
          />
        </div>
      )}
      {children}
    </div>
  );
}
