import { Award, CheckCircle2, CircleDollarSign, Users, XCircle, AlertTriangle } from "lucide-react";

import { CATEGORICAL_COLORS, STATUS_COLORS } from "@/components/charts/palette";
import { Reveal } from "@/components/motion";
import { KPITrendCard } from "@/components/ui/KPITrendCard";
import { METRIC_TONES } from "@/components/ui/MetricCard";
import type { StudentFeeStats } from "@/api/billing";


export function StudentFeesSummaryCards({ stats: summary }: { stats: StudentFeeStats }) {
  const n = (s: keyof StudentFeeStats["byStatus"]) => summary.byStatus[s] ?? 0;
  const stats = [
    {
      label: "Total Students", value: summary.students, icon: Users, tone: METRIC_TONES.blue,
      sparkColor: CATEGORICAL_COLORS[0],
    },
    {
      label: "Fully Paid", value: n("Paid"), icon: CheckCircle2, tone: METRIC_TONES.green,
      sparkColor: STATUS_COLORS.good,
    },
    {
      label: "Partially Paid", value: n("Partial"), icon: CircleDollarSign, tone: METRIC_TONES.amber,
      sparkColor: STATUS_COLORS.warning,
    },
    {
      label: "Unpaid", value: n("Due"), icon: XCircle, tone: METRIC_TONES.red,
      sparkColor: STATUS_COLORS.critical,
    },
    {
      label: "Overdue", value: n("Overdue"), icon: AlertTriangle, tone: METRIC_TONES.red,
      sparkColor: CATEGORICAL_COLORS[2],
    },
    {
      label: "Scholarship Students", value: summary.withDiscount, icon: Award, tone: METRIC_TONES.purple,
      sparkColor: CATEGORICAL_COLORS[4],
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {stats.map((s, i) => (
        <Reveal key={s.label} delay={i * 40}>
          <KPITrendCard
            label={s.label}
            value={s.value}
            icon={s.icon}
            iconCls={s.tone}
            sparklineColor={s.sparkColor}
          />
        </Reveal>
      ))}
    </div>
  );
}
