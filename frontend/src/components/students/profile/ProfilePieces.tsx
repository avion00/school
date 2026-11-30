import { AlertTriangle, ArrowRight, Wallet } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { useCan } from "@/components/access/useAccess";
import { ChartLegend } from "@/components/charts/ChartLegend";
import { PillBarChart } from "@/components/charts/ColumnChart";
import { GaugeChart } from "@/components/charts/GaugeChart";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatMoney } from "@/lib/format";
import type { StudentAttendance, StudentFees } from "@/types/student";

const GOOD_ATTENDANCE = 90;
const LEAVE_DAYS_TO_MARK = 4;

/** Monthly attendance bars: ≥90% dark, below lighter, months with leave hatched. */
export function AttendanceBars({ attendance, height = 120, title }: { attendance: StudentAttendance; height?: number; title: string }) {
  return (
    <div>
      <PillBarChart
        title={title}
        data={attendance.months.map((m) => ({ label: m.label, fullLabel: m.month, value: m.percent, hatched: m.leave >= LEAVE_DAYS_TO_MARK }))}
        max={100}
        valueLabels
        tone={(d) => ((d.value ?? 0) >= GOOD_ATTENDANCE ? "primary" : "light")}
        defaultActive={-1}
        formatValue={(v) => `${Math.round(v)}%`}
        height={height}
      />
      <ChartLegend
        className="mt-2"
        items={[
          { label: "Present", swatch: "primary" },
          { label: `Below ${GOOD_ATTENDANCE}%`, swatch: "light" },
          { label: "Leave", swatch: "hatch" },
        ]}
      />
    </div>
  );
}

/** Paid share gauge + "Rs 48,000 of Rs 60,000" + due chip + Pay Now. */
const STATUS_ONLY = { paid: { tone: "success", label: "Fees paid up" }, due: { tone: "warning", label: "Fees due" }, overdue: { tone: "danger", label: "Fees overdue" } } as const;

export function FeeStatusPanel({ fees, onPay }: { fees: StudentFees; onPay: () => void }) {
  const canCollect = useCan("fees.create");
  const pct = fees.billed ? Math.round((fees.paid / fees.billed) * 100) : 0;
  if (fees.statusOnly) {
    const status = STATUS_ONLY[fees.statusOnly];
    return (
      <div className="flex flex-col items-center gap-2 py-6 text-center">
        <StatusChip tone={status.tone} size="md">{status.label}</StatusChip>
        <p className="text-xs text-fg-muted">Your role shows the fee status only, without amounts.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="w-full max-w-[13rem]">
        <GaugeChart
          label={`${pct}% of fees paid`}
          value={`${pct}%`}
          caption="Paid"
          segments={[
            { label: "Paid", value: fees.paid, kind: "primary" },
            { label: "Due", value: Math.max(0, fees.due), kind: "hatch" },
          ]}
        />
      </div>
      <p className="text-sm text-fg">
        <span className="font-semibold">{formatMoney(fees.paid)}</span> of {formatMoney(fees.billed)}
      </p>
      {fees.due > 0 ? (
        <StatusChip tone="danger" appearance="outline" size="md">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
          Due: {formatMoney(fees.due)}
        </StatusChip>
      ) : (
        <StatusChip tone="success" size="md">Fully paid</StatusChip>
      )}
      {fees.due > 0 && canCollect && (
        <Button shape="pill" size="lg" onClick={onPay} className="w-full max-w-[12rem]">
          <Wallet aria-hidden />
          Pay Now
        </Button>
      )}
    </div>
  );
}


/** Shows what is owed and opens the fee counter for this student. */
export function CollectFeeDialog({ open, onOpenChange, studentId, studentName, due }: { open: boolean; onOpenChange: (o: boolean) => void; studentId: string; studentName: string; due: number }) {
  const navigate = useNavigate();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md gap-0 rounded-card border-border bg-surface p-card shadow-pop sm:rounded-card">
        <DialogTitle className="text-lg font-semibold text-fg">Collect fee</DialogTitle>
        <DialogDescription className="mt-1 text-sm text-fg-muted">
          {studentName} · outstanding <span className="font-semibold text-danger">{formatMoney(due)}</span>
        </DialogDescription>
        <p className="mt-4 text-sm text-fg">The counter lists the unpaid items, takes the payment and issues the receipt.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>Close</Button>
          <Button shape="pill" onClick={() => navigate(`/finance/collect?student=${studentId}`)}>
            Open Collect Fee <ArrowRight aria-hidden />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
