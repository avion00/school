import type { Broadcast } from "@/api/types/messages";
import { formatNumber } from "@/lib/format";

export function BroadcastStats({ broadcast }: { broadcast: Broadcast }) {
  const deliveredPct = Math.round((broadcast.delivered / broadcast.audienceCount) * 100) || 0;
  const readPct = Math.round((broadcast.read / broadcast.audienceCount) * 100) || 0;

  return (
    <div className="grid grid-cols-3 gap-3">
      <div className="rounded-xl bg-muted/40 p-3 text-center">
        <p className="text-[1.0625rem] font-semibold tabular-nums text-foreground">{formatNumber(broadcast.audienceCount)}</p>
        <p className="text-[0.65625rem] text-muted-foreground">Audience</p>
      </div>
      <div className="rounded-xl bg-muted/40 p-3 text-center">
        <p className="text-[1.0625rem] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">{deliveredPct}%</p>
        <p className="text-[0.65625rem] text-muted-foreground">Delivered ({formatNumber(broadcast.delivered)})</p>
      </div>
      <div className="rounded-xl bg-muted/40 p-3 text-center">
        <p className="text-[1.0625rem] font-semibold tabular-nums text-primary">{readPct}%</p>
        <p className="text-[0.65625rem] text-muted-foreground">Read ({formatNumber(broadcast.read)})</p>
      </div>
    </div>
  );
}
