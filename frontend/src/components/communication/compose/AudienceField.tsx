import { ChevronDown, Plus, Users, X } from "lucide-react";

import { fmtCount } from "@/components/communication/meta";
import { CountUp } from "@/components/ui/CountUp";
import { Dropdown } from "@/components/ui/Dropdown";
import { audiencePicks, QUICK, labelOfRule } from "@/components/communication/compose/audienceOptions";
import { ruleKey } from "@/lib/communication/audience";
import { useAudienceGroups } from "@/hooks/academics";
import { useCan } from "@/components/access/useAccess";
import { cn } from "@/lib/utils";
import type { AudienceRule } from "@/types/communication";

/**
 * "To" field: chosen audience chips, quick audience pills, a picker for class,
 * section, house, stream, subject, department and route groups, and the live recipient count (de-duplicated).
 */
export function AudienceField({
  rules,
  onChange,
  reaching,
  duplicates,
  invalid,
}: {
  rules: AudienceRule[];
  onChange: (rules: AudienceRule[]) => void;
  reaching: number;
  duplicates?: number;
  invalid?: boolean;
}) {
  const keys = new Set(rules.map(ruleKey));
  const aid = useCan("parents.aid.review");
  const volunteers = useCan("parents.volunteers.manage");
  const picks = audiencePicks(useAudienceGroups().data, { aid, volunteers });
  const add = (more: AudienceRule[]) => onChange([...rules, ...more.filter((r) => !keys.has(ruleKey(r)))]);
  const remove = (r: AudienceRule) => onChange(rules.filter((x) => ruleKey(x) !== ruleKey(r)));

  return (
    <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0 space-y-2.5">
        <div className={cn("flex min-h-12 flex-wrap items-center gap-2 rounded-tile border bg-surface px-3 py-2", invalid ? "border-danger" : "border-border")}>
          <ul className="contents" aria-label="Recipients">
            {rules.map((r) => (
              <li key={ruleKey(r)} className="flex items-center gap-1 rounded-pill bg-surface-muted py-1 pl-3 pr-1 text-sm font-medium text-fg">
                {labelOfRule(r)}
                <button type="button" onClick={() => remove(r)} aria-label={`Remove ${labelOfRule(r)}`} className="grid h-6 w-6 place-items-center rounded-pill text-fg-muted hover:bg-surface hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          {!rules.length && <span className="text-sm text-fg-muted">Choose who should get this…</span>}
          <Dropdown
            label="Add recipients"
            onSelect={(v) => {
              const p = picks.find((x) => x.value === v);
              if (p) add([p.rule]);
            }}
            items={picks.filter((p) => !keys.has(ruleKey(p.rule))).map((p) => ({ value: p.value, label: p.label }))}
            className="max-h-80 overflow-y-auto"
            trigger={
              <button type="button" className="ml-auto inline-flex h-8 items-center gap-1 rounded-pill px-2 text-sm text-fg-muted hover:bg-surface-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60" aria-label="Add a class, section, house, subject, department or route">
                <Plus className="h-4 w-4" aria-hidden />
                <ChevronDown className="h-4 w-4" aria-hidden />
              </button>
            }
          />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Quick audiences">
          {QUICK.map((q) => {
            const on = q.rules.every((r) => keys.has(ruleKey(r)));
            return (
              <button
                key={q.id}
                type="button"
                aria-pressed={on}
                onClick={() => (on ? onChange(rules.filter((r) => !q.rules.some((x) => ruleKey(x) === ruleKey(r)))) : add(q.rules))}
                className={cn(
                  "h-8 rounded-pill border px-3 text-xs font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                  on ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface text-fg hover:bg-surface-muted",
                )}
              >
                {q.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex items-center gap-3 self-start rounded-tile bg-primary-soft px-4 py-3 text-primary" aria-live="polite">
        <Users className="h-6 w-6" aria-hidden />
        <div className="text-sm leading-tight">
          <span className="block">Reaching</span>
          <span className="block font-semibold tabular">
            <CountUp value={reaching} format={fmtCount} duration={0.35} /> people
          </span>
          {!!duplicates && <span className="block text-2xs text-fg-muted">{fmtCount(duplicates)} duplicates removed</span>}
        </div>
      </div>
    </div>
  );
}
