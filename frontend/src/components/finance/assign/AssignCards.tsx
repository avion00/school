import { useState } from "react";
import { Briefcase, CalendarCheck, CircleAlert, FileText, Gift, Info, Percent, Play, Plus, Settings2, Trophy, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { RingChart } from "@/components/charts/RingChart";
import { NewRuleDialog } from "@/components/finance/assign/AssignDialogs";
import { financePaths } from "@/components/finance/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { ListSkeleton } from "@/components/ui/ListItem";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { useConcessionRules, useInvoicePreview, usePreviewRule, useScholarships, useSetRule } from "@/hooks/finance/useFinance";
import { formatMoney, formatNumber } from "@/lib/format";
import type { ConcessionKind, ConcessionPreview, ConcessionRule } from "@/types/finance";

const RULE_ICON: Record<ConcessionKind, typeof Gift> = { sibling: Gift, staff: Briefcase, early: CalendarCheck, scholarship: Trophy, custom: Percent };

/** Rules that apply by themselves. Switching one shows who it affects first. */
export function ConcessionRulesCard() {
  const query = useConcessionRules();
  const preview = usePreviewRule();
  const set = useSetRule();
  const [pending, setPending] = useState<{ rule: ConcessionRule; enabled: boolean; effect: ConcessionPreview } | null>(null);
  const [adding, setAdding] = useState(false);
  return (
    <Card
      title="Concession Rules"
      icon={Settings2}
      className="h-full"
      actions={
        <StatusChip tone="success" size="md">
          <Settings2 className="h-3.5 w-3.5" aria-hidden />
          Auto
        </StatusChip>
      }
    >
      <AsyncContent query={query} skeleton={<ListSkeleton rows={3} />}>
        {({ rules, limit }) => (
          <div className="flex h-full flex-col gap-3">
            <div>
              {rules.map((rule) => (
                <RuleToggleRow
                  key={rule.id}
                  icon={RULE_ICON[rule.kind]}
                  title={rule.kind === "custom" ? `${rule.name}: ${rule.percent}% for Class ${rule.classId?.slice(1)}` : rule.name}
                  checked={rule.enabled}
                  disabled={preview.isPending}
                  onCheckedChange={(enabled) => preview.mutate({ id: rule.id, enabled }, { onSuccess: (effect) => setPending({ rule, enabled, effect }) })}
                />
              ))}
            </div>
            <Button variant="ghost" size="sm" shape="pill" className="self-start text-primary" onClick={() => setAdding(true)}>
              <Plus aria-hidden />
              New rule
            </Button>
            <Callout tone="warning" icon={CircleAlert} className="mt-auto">
              <Link to={financePaths.settings("approvals")} className="underline-offset-2 hover:underline">
                Discounts above {formatMoney(limit)}/month need approval
              </Link>
            </Callout>
          </div>
        )}
      </AsyncContent>
      <ConfirmDialog
        open={Boolean(pending)}
        onOpenChange={(o) => !o && setPending(null)}
        icon={Percent}
        title={`Switch ${pending?.enabled ? "on" : "off"} this rule?`}
        description={pending?.rule.name}
        confirmLabel={pending?.enabled ? "Switch on" : "Switch off"}
        loading={set.isPending}
        onConfirm={() =>
          pending &&
          set.mutate(
            { id: pending.rule.id, enabled: pending.enabled },
            {
              onSuccess: () => toast.success(`Rule switched ${pending.enabled ? "on" : "off"}. It applies to the next invoices.`),
              onSettled: () => setPending(null),
            },
          )
        }
      >
        {pending && (
          <p className="text-sm text-fg">
            {pending.effect.students} students · {formatMoney(pending.effect.monthly)} {pending.enabled ? "less" : "more"} billed each month
            {pending.rule.kind === "early" && " (when they pay on time)"}
          </p>
        )}
      </ConfirmDialog>
      <NewRuleDialog open={adding} onOpenChange={setAdding} />
    </Card>
  );
}

const RING = { merit: "success", need: "warning", sports: "success" } as const;

export function ScholarshipsCard({ viewAll }: { viewAll?: () => void }) {
  const query = useScholarships();
  return (
    <Card
      title="Scholarships"
      icon={Trophy}
      className="h-full"
      actions={
        viewAll && (
          <Button variant="ghost" size="sm" shape="pill" className="text-primary" onClick={viewAll}>
            View All
          </Button>
        )
      }
    >
      <AsyncContent query={query} skeleton={<Skeleton className="h-36 w-full rounded-tile" />}>
        {(list) => (
          <ul className="grid gap-3 sm:grid-cols-3">
            {list.map((s) => (
              <li key={s.id} className="flex flex-col gap-2 rounded-tile border border-border p-3">
                <div>
                  <p className="text-sm font-semibold text-fg">{s.name}</p>
                  <p className="text-xs text-fg-muted">{s.students.length} students</p>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <AvatarGroup size="sm" maxVisible={3} items={s.students.map((x) => ({ id: x.id, name: x.name }))} />
                  <div className="relative">
                    <RingChart value={s.percent} tone={RING[s.id]} size="lg" label={`${s.name}: ${s.percentLabel} of tuition`} />
                    <span aria-hidden className="absolute inset-0 flex items-center justify-center text-xs font-semibold text-fg">
                      {s.percentLabel}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-fg-muted">
                  Total: <span className="font-semibold tabular text-fg">{formatMoney(s.annual)}</span> / year
                </p>
              </li>
            ))}
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
}

export function InvoiceSummaryCard({ onPreview, onGenerate }: { onPreview: () => void; onGenerate: () => void }) {
  const query = useInvoicePreview();
  return (
    <Card title={`Invoice Preview${query.data ? ` — ${query.data.monthLabel}` : ""}`} icon={FileText} className="h-full">
      <AsyncContent query={query} skeleton={<Skeleton className="h-32 w-full rounded-tile" />}>
        {(p) => (
          <div className="flex h-full flex-col gap-4">
            <dl className="grid grid-cols-2 gap-y-3 sm:grid-cols-4 sm:divide-x sm:divide-border">
              {(
                [
                  ["Students", formatNumber(p.students), "text-fg", Users],
                  ["Gross Amount", formatMoney(p.gross), "text-fg", null],
                  ["Concessions", formatMoney(-p.concessions), "text-success", null],
                  ["Net Amount", formatMoney(p.net), "text-fg font-semibold", null],
                ] as const
              ).map(([label, value, tone]) => (
                <div key={label} className="sm:px-3 sm:first:pl-0 sm:last:pr-0">
                  <dt className="text-xs text-fg-muted">{label}</dt>
                  <dd className={`text-lg font-medium tabular ${tone}`}>{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-auto flex flex-wrap items-center gap-3">
              <p className="flex min-w-[12rem] flex-1 items-center gap-2 text-xs text-fg-muted">
                <Info className="h-4 w-4" aria-hidden />
                {p.students ? "Nothing is billed until you confirm" : `Everyone is billed for ${p.monthLabel}`}
              </p>
              <Button variant="outline-primary" shape="pill" onClick={onPreview} disabled={!p.students}>
                Preview invoices
              </Button>
              <Button shape="pill" onClick={onGenerate} disabled={!p.students}>
                <Play aria-hidden />
                Generate
              </Button>
            </div>
          </div>
        )}
      </AsyncContent>
    </Card>
  );
}
