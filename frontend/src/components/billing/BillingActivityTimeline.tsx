import type { BillingActivity } from "@/api/types/billing";
import { useMoney } from "@/api/billing";
import { formatDate } from "@/lib/format";

function formatWhen(iso: string) {
  // Activity times are day-level (payment and invoice dates), so show the date only.
  return formatDate(iso);
}

export function BillingActivityTimeline({ activities }: { activities: BillingActivity[] }) {
  const money = useMoney();
  const sorted = [...activities].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  return (
    <ol className="relative space-y-4 pl-4">
      <div className="absolute bottom-1 left-[3px] top-1 w-px bg-border" aria-hidden="true" />
      {sorted.map((a) => (
        <li key={a.id} className="relative pl-4">
          <span className="absolute -left-[1px] top-1 h-[7px] w-[7px] -translate-x-1/2 rounded-full bg-primary ring-2 ring-card" />
          <p className="text-[0.78125rem] font-medium leading-snug text-foreground">
            {a.action}
            {a.amount !== undefined && <span className="ml-1.5 font-semibold text-foreground/80">{money(a.amount)}</span>}
          </p>
          <p className="mt-0.5 text-[0.6875rem] text-muted-foreground">{[a.by, formatWhen(a.at)].filter(Boolean).join(" · ")}</p>
        </li>
      ))}
    </ol>
  );
}
