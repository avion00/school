/** Which records a role sees in each area, and which details are hidden. */
import { Coins, PenLine, Phone } from "lucide-react";

import { MODULE_ICON } from "@/components/access/moduleIcons";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { IconTile } from "@/components/ui/IconTile";
import { StatusChip } from "@/components/ui/StatusChip";
import { MODULE_LABEL, type ModuleId } from "@/lib/access/permissions";
import { SCOPE_LABEL, SCOPE_SENTENCE, SCOPED_MODULES, type ScopeKind } from "@/lib/access/scope";
import { cn } from "@/lib/utils";
import type { FieldRules, Permission, Role } from "@/types/access";

export function ScopeEditor({
  roleName,
  permissions,
  scopes,
  fields,
  onChange,
  disabled,
}: {
  roleName: string;
  /** Areas without "view" show as not available. */
  permissions: readonly Permission[];
  scopes: Role["scopes"];
  fields: FieldRules;
  onChange: (next: { scopes: Role["scopes"]; fields: FieldRules }) => void;
  disabled?: boolean;
}) {
  const modules = Object.entries(SCOPED_MODULES) as [ModuleId, readonly ScopeKind[]][];
  return (
    <div className="space-y-6">
      <section aria-labelledby="scope-records">
        <h3 id="scope-records" className="text-sm font-semibold text-fg">
          Which records they see
        </h3>
        <ul className="mt-2">
          {modules.map(([module, kinds]) => {
            const open = permissions.includes(`${module}.view` as Permission);
            const value = scopes[module] ?? "all";
            return (
              <li key={module} className="flex flex-wrap items-center gap-3 border-b border-border/60 py-3 last:border-b-0">
                <IconTile icon={MODULE_ICON[module]} size="sm" tone={open ? "brand" : "neutral"} />
                <div className="min-w-[10rem] flex-1">
                  <p className={cn("text-sm font-medium", open ? "text-fg" : "text-fg-muted")}>{MODULE_LABEL[module]}</p>
                  <p className="text-xs text-fg-muted">{open ? `Can see ${SCOPE_SENTENCE[value]}` : "No access to this area"}</p>
                </div>
                {open ? (
                  <SegmentedControl<ScopeKind>
                    semantics="radio"
                    variant="pills"
                    size="xs"
                    className="max-w-full flex-wrap"
                    ariaLabel={`${MODULE_LABEL[module]}: which records ${roleName} sees`}
                    value={value}
                    onChange={(kind) => !disabled && onChange({ scopes: { ...scopes, [module]: kind }, fields })}
                    options={kinds.map((k) => ({ value: k, label: SCOPE_LABEL[k], disabled: disabled && k !== value }))}
                  />
                ) : (
                  <StatusChip tone="neutral">Turn on View in Permissions</StatusChip>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="scope-fields">
        <h3 id="scope-fields" className="text-sm font-semibold text-fg">
          Which details they see
        </h3>
        <div className="mt-1">
          <RuleToggleRow
            icon={Phone}
            title="Show students' phone numbers"
            description={fields.studentPhones ? "Full numbers are shown." : "Numbers are masked: 98••••••21."}
            checked={fields.studentPhones}
            disabled={disabled}
            onCheckedChange={(studentPhones) => onChange({ scopes, fields: { ...fields, studentPhones } })}
          />
          <div className="flex flex-wrap items-center gap-3 border-b border-border py-3">
            <IconTile icon={Coins} size="sm" tone="brand" />
            <p className="min-w-[10rem] flex-1 text-sm font-medium text-fg">Fees: amounts or status only</p>
            <SegmentedControl
              semantics="radio"
              variant="pills"
              size="xs"
              ariaLabel="Fee details"
              value={fields.fees}
              onChange={(fees) => !disabled && onChange({ scopes, fields: { ...fields, fees } })}
              options={[
                { value: "amounts" as const, label: "Amounts" },
                { value: "status" as const, label: "Status only" },
                { value: "hidden" as const, label: "Hidden" },
              ].map((o) => ({ ...o, disabled: disabled && o.value !== fields.fees }))}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 py-3">
            <IconTile icon={PenLine} size="sm" tone="brand" />
            <p className="min-w-[10rem] flex-1 text-sm font-medium text-fg">Marks: all subjects or own subjects</p>
            <SegmentedControl
              semantics="radio"
              variant="pills"
              size="xs"
              ariaLabel="Marks shown"
              value={fields.marks}
              onChange={(marks) => !disabled && onChange({ scopes, fields: { ...fields, marks } })}
              options={[
                { value: "all" as const, label: "All subjects" },
                { value: "own-subjects" as const, label: "Own subjects" },
              ].map((o) => ({ ...o, disabled: disabled && o.value !== fields.marks }))}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
