import { ArrowRight, CreditCard, Receipt } from "lucide-react";
import { Link } from "react-router-dom";

import { PAYMENT_METHOD } from "@/components/dashboard/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Card } from "@/components/ui/card";
import { DataTable, TableSkeleton, type DataTableColumn } from "@/components/ui/DataTable";
import { StatusChip } from "@/components/ui/StatusChip";
import { useRecentPayments } from "@/hooks/dashboard/useDashboard";
import { formatMoney, formatTime } from "@/lib/format";
import type { MethodFilter, Payment } from "@/types/dashboard";

const COLUMNS: DataTableColumn<Payment>[] = [
  { key: "receipt", header: "Receipt No.", render: (p) => <span className="text-fg">{p.receiptNo}</span>, sortValue: (p) => p.receiptNo, showFrom: 520 },
  { key: "student", header: "Student Name", card: "title", render: (p) => <span className="font-medium">{p.studentName}</span>, sortValue: (p) => p.studentName },
  { key: "method", header: "Method", render: (p) => <StatusChip tone={PAYMENT_METHOD[p.method]}>{p.method}</StatusChip>, sortValue: (p) => p.method },
  {
    key: "amount",
    header: "Amount",
    align: "right",
    render: (p) => <span className="font-semibold tabular text-success">{formatMoney(p.amount)}</span>,
    sortValue: (p) => p.amount,
  },
  { key: "time", header: "Time", render: (p) => <span className="tabular text-fg-muted">{formatTime(p.paidAt, { pad: true })}</span>, sortValue: (p) => p.paidAt, hideOnMobile: true, showFrom: 640 },
];

/** Latest fee payments, filterable by method from the page header. */
export function RecentPaymentsCard({ method }: { method: MethodFilter }) {
  const query = useRecentPayments();
  return (
    <Card
      title="Recent Payments"
      icon={CreditCard}
      className="h-full"
      actions={
        <Link to="/finance/payments" className="inline-flex items-center gap-1.5 rounded-pill px-2 py-1 text-body font-medium text-primary hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
          View All
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      }
    >
      <AsyncContent query={query} compact skeleton={<TableSkeleton rows={4} columns={5} />} empty={{ title: "No payments yet", icon: Receipt }}>
        {(rows) => (
          <DataTable
            caption="Recent fee payments"
            cardsOnPhone
            columns={COLUMNS}
            rows={rows.filter((p) => method === "all" || p.method === method)}
            rowKey={(p) => p.id}
            empty={{ title: `No ${method} payments`, icon: Receipt }}
          />
        )}
      </AsyncContent>
    </Card>
  );
}
