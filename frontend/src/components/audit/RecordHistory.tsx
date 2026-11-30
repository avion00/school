import { History } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { Timeline, TimelineSkeleton } from "@/components/ui/Timeline";
import { useMayReadHistory, useRecordHistory } from "@/hooks/audit/useAudit";
import { useFormat } from "@/hooks/useFormat";
import type { AuditModule } from "@/types/access";

import { KIND_ICON, KIND_TONE } from "./meta";

const SHOWN = 6;

/**
 * The audit timeline of one record. Renders nothing for people whose audit
 * access doesn't cover the module.
 */
export function RecordHistory({ module, ids, bare, className }: { module: AuditModule; ids: string[]; /** Without the card (inside a tab or drawer). */ bare?: boolean; className?: string }) {
  const allowed = useMayReadHistory(module);
  const query = useRecordHistory(ids, allowed);
  const format = useFormat();
  if (!allowed) return null;

  const rows = query.data ?? [];
  let body;
  if (query.isError) body = <ErrorState onRetry={() => void query.refetch()} compact />;
  else if (!query.data) body = <TimelineSkeleton rows={3} />;
  else if (!rows.length) body = <EmptyState icon={History} title="No changes recorded yet" description="Changes to this record will be listed here." compact />;
  else
    body = (
      <>
        <Timeline
          items={rows.slice(0, SHOWN).map((r) => ({
            id: r.entry.id,
            tone: KIND_TONE[r.kind],
            icon: KIND_ICON[r.kind],
            title: r.text,
            description: [format.dateTime(r.entry.at), r.entry.source === "auto" ? `Automatic · ${r.entry.rule ?? ""}` : null].filter(Boolean).join(" · "),
          }))}
        />
        <Button asChild variant="link" size="xs" className="mt-3 h-auto p-0">
          <Link to={`/audit?record=${encodeURIComponent(ids[0])}`}>
            {rows.length > SHOWN ? `See all ${rows.length} entries` : "Open in the audit log"}
          </Link>
        </Button>
      </>
    );

  if (bare) return <div className={className}>{body}</div>;
  return (
    <Card title="History" icon={History} subtitle="Who changed this record, and when" className={className}>
      {body}
    </Card>
  );
}
