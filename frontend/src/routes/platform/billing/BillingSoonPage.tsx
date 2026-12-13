/** Plans & Billing tabs that arrive in Part 3: reminders, coupons, settings. */
import { Construction } from "lucide-react";
import { useLocation } from "react-router-dom";

import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { BillingPage } from "@/components/platform/billing/BillingPage";
import { BILLING_TABS, billingTabOf } from "@/components/platform/billing/meta";

const WHAT: Partial<Record<(typeof BILLING_TABS)[number]["value"], string>> = {
  dunning: "Reminders before and after renewals, and when a school is suspended.",
  coupons: "Discount codes for plans.",
  settings: "VAT, invoice numbering, payment terms and reminder rules.",
};

export function BillingSoonPage() {
  const tab = billingTabOf(useLocation().pathname);
  const label = BILLING_TABS.find((t) => t.value === tab)?.label ?? "Billing";
  return (
    <BillingPage title={label} description={WHAT[tab]}>
      <Card>
        <EmptyState icon={Construction} title="Coming next" description={WHAT[tab]} />
      </Card>
    </BillingPage>
  );
}
