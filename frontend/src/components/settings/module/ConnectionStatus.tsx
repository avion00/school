import { Loader2 } from "lucide-react";

import { StatusChip, type ChipTone } from "@/components/ui/StatusChip";
import { useFormat } from "@/hooks/useFormat";
import type { ConnectionState } from "@/types/settings";

const STATE: Record<ConnectionState, { label: string; tone: ChipTone }> = {
  connected: { label: "Connected", tone: "success" },
  failed: { label: "Failing", tone: "danger" },
  untested: { label: "Not tested", tone: "warning" },
  off: { label: "Off", tone: "neutral" },
};

/** Whether an integration works, why not, and when it was last used. */
export function ConnectionStatus({ status, message, lastUsedAt, lastTestedAt, testing }: { status: ConnectionState; message?: string | null; lastUsedAt?: string | null; lastTestedAt?: string | null; testing?: boolean }) {
  const format = useFormat();
  const s = STATE[status];
  return (
    <div role="status" className="space-y-1">
      {testing ? (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-muted">
          <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />
          Testing the connection…
        </span>
      ) : (
        <StatusChip tone={s.tone} dot>
          {s.label}
        </StatusChip>
      )}
      {status === "failed" && message && <p className="text-xs text-danger">{message}</p>}
      <p className="text-xs text-fg-muted">
        {lastUsedAt ? `Last used ${format.dateTime(lastUsedAt)}` : "Never used"}
        {lastTestedAt ? ` · tested ${format.date(lastTestedAt, { style: "dayMonth" })}` : ""}
      </p>
    </div>
  );
}
