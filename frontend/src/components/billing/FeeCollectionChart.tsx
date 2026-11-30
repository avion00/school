import { useMemo } from "react";

import { FeeCollectionChart as GenericFeeCollectionChart } from "@/components/charts/FeeCollectionChart";
import { useMoney } from "@/api/billing";

/** Amount collected so far per class, from the student fee roster. */
/** Fees collected per class (server totals: GET /fees/student-fees/stats/). */
export function FeeCollectionChart({ byClass: totals }: { byClass: { className: string; paid: number }[] }) {
  const money = useMoney();
  const data = useMemo(() => {
    const byClass = new Map<string, number>();
    for (const t of totals) byClass.set(t.className, (byClass.get(t.className) ?? 0) + t.paid);
    return [...byClass].map(([label, collected]) => ({ label, collected }));
  }, [totals]);
  return <GenericFeeCollectionChart data={data} subtitle="Amount collected so far, per class" valueFormatter={money.short} />;
}
