import { History, RotateCcw } from "lucide-react";

import { formatWhen } from "@/components/teachers/meta";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip, type ChipTone } from "@/components/ui/StatusChip";
import type { TimetableVersion } from "@/types/timetable";

export type VersionRow = TimetableVersion & { restorable: boolean };

const STATUS: Record<TimetableVersion["status"], { label: string; tone: ChipTone }> = {
  published: { label: "Published", tone: "success" },
  draft: { label: "Draft", tone: "warning" },
  archived: { label: "Archived", tone: "neutral" },
};

/** Published and earlier versions; an archived one with kept lessons can be restored as a draft. */
export function VersionHistoryDrawer({
  open,
  onOpenChange,
  versions,
  loading,
  onRestore,
  restoring,
  description = "Restoring a version copies it into a draft; nothing changes until you publish.",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  versions: VersionRow[] | undefined;
  loading?: boolean;
  onRestore: (v: VersionRow) => void;
  restoring?: string | null;
  /** Line under the title (default: the timetable's restore note). */
  description?: string;
}) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange} title="Version history" description={description} widthClassName="max-w-md">
      <ol className="space-y-2 p-5" aria-label="Timetable versions">
        {loading || !versions
          ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-20 rounded-tile" />)
          : versions.map((v) => (
              <li key={v.id} className="flex items-start gap-3 rounded-tile border border-border/60 p-3">
                <History className="mt-0.5 h-4 w-4 shrink-0 text-fg-muted" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-fg">
                    v{v.number}
                    <StatusChip tone={STATUS[v.status].tone} size="sm">{STATUS[v.status].label}</StatusChip>
                  </p>
                  <p className="mt-0.5 text-xs text-fg-muted">
                    {v.createdBy} · {formatWhen(v.publishedAt ?? v.createdAt)}
                  </p>
                  {v.note && <p className="mt-1 text-xs text-fg">{v.note}</p>}
                </div>
                {v.restorable && (
                  <Button size="xs" variant="outline" className="gap-1.5" disabled={Boolean(restoring)} onClick={() => onRestore(v)}>
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                    {restoring === v.id ? "Restoring…" : "Restore"}
                  </Button>
                )}
              </li>
            ))}
      </ol>
    </Drawer>
  );
}
