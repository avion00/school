import { useMemo } from "react";
import { BarChart3, Cpu, Lock, ShieldCheck, Sparkles, SlidersHorizontal } from "lucide-react";

import { AiUnavailable } from "@/components/ai/AiBits";
import { ChoiceChips, ImpactNote } from "@/components/platform/settings/PlatformField";
import { usePlanChoices, useSchoolChoices } from "@/components/platform/settings/opsHooks";
import { PlatformField } from "@/components/platform/settings/PlatformField";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { useCanEditPlatformSection, usePlatformField } from "@/components/platform/settings/usePlatformSettings";
import { SettingsCard } from "@/components/settings/module/SettingRow";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Switch } from "@/components/ui/switch";
import { formatNumber } from "@/lib/format";
import { AI_FEATURES, rolloutBucket, type AiFeatureConfig, type AiFeatureId, type AiFeatures } from "@/lib/settings/platform/ops";
import { setDraft } from "@/services/platform/platformSettingsService";

/** Mock usage this month: stable per feature and school, so the bars don't jump. */
function usageOf(feature: AiFeatureId, schoolId: string) {
  return 20 + rolloutBucket(feature, schoolId) * 4;
}

type Row = (typeof AI_FEATURES)[number] & { config: AiFeatureConfig; used: number; overrides: number };

function FeaturesCard() {
  const field = usePlatformField("ai.features");
  const features = field.value as AiFeatures;
  const canEdit = useCanEditPlatformSection("ai");
  const plans = usePlanChoices();
  const schools = useSchoolChoices();
  const set = (id: AiFeatureId, patch: Partial<AiFeatureConfig>) => setDraft("ai.features", { ...features, [id]: { ...features[id], ...patch } });
  const rows: Row[] = AI_FEATURES.map((f) => ({ ...f, config: features[f.id], used: Math.round(schools.reduce((n, s) => n + usageOf(f.id, s.value), 0) / Math.max(1, schools.length)), overrides: schools.filter((s) => rolloutBucket(`${f.id}:override`, s.value) < 8).length }));
  const columns: DataTableColumn<Row>[] = [
    {
      key: "feature",
      header: "Feature",
      card: "title",
      render: (r) => (
        <div className="min-w-0">
          <p className="font-medium text-fg">{r.label}</p>
          <p className="text-xs text-fg-muted">{r.help}</p>
        </div>
      ),
    },
    { key: "on", header: "On", render: (r) => <Switch checked={r.config.enabled} onCheckedChange={(v) => set(r.id, { enabled: v })} disabled={!canEdit} aria-label={`${r.label} on`} /> },
    {
      key: "plans",
      header: "Plans",
      showFrom: 640,
      render: (r) => <ChoiceChips label={`Plans with ${r.label}`} options={plans} value={r.config.plans.length ? r.config.plans : plans.map((p) => p.value)} onChange={(next) => set(r.id, { plans: next.length === plans.length ? [] : next })} disabled={!canEdit} />,
    },
    { key: "limit", header: "Per school / month", render: (r) => <NumberStepper label={`${r.label} monthly limit`} value={r.config.monthlyLimit} onChange={(v) => set(r.id, { monthlyLimit: v })} min={0} max={100000} step={100} disabled={!canEdit} />, showFrom: 900 },
    {
      key: "usage",
      header: "Average use",
      showFrom: 1100,
      render: (r) => (
        <div className="w-32 space-y-1">
          <ProgressBar value={r.config.monthlyLimit ? Math.min(100, Math.round((r.used / r.config.monthlyLimit) * 100)) : 0} label={`${r.label} usage`} />
          <p className="text-2xs text-fg-muted">
            {formatNumber(r.used)} {r.config.monthlyLimit ? `of ${formatNumber(r.config.monthlyLimit)}` : "· no limit"}
            {r.overrides ? ` · ${r.overrides} school ${r.overrides === 1 ? "override" : "overrides"}` : ""}
          </p>
        </div>
      ),
    },
  ];
  return (
    <Card title="Features" icon={SlidersHorizontal} subtitle="Empty plan chips = every plan. 0 = no monthly limit. Changes go to Review Changes." className="p-card" wrapHeader>
      <DataTable caption="AI features" columns={columns} rows={rows} rowKey={(r) => r.id} cardsOnPhone />
      {field.edited && <ImpactNote field="ai.features" before={field.current} after={field.value} />}
    </Card>
  );
}

function UsageCard() {
  const schools = useSchoolChoices();
  const byFeature = useMemo(() => AI_FEATURES.map((f) => ({ label: f.label, value: schools.reduce((n, s) => n + usageOf(f.id, s.value), 0) })).sort((a, b) => b.value - a.value), [schools]);
  const bySchool = useMemo(() => schools.map((s) => ({ label: s.label, value: AI_FEATURES.reduce((n, f) => n + usageOf(f.id, s.value), 0) })).sort((a, b) => b.value - a.value).slice(0, 5), [schools]);
  const total = byFeature.reduce((n, r) => n + r.value, 0);
  const top = Math.max(1, ...byFeature.map((r) => r.value));
  const topSchool = Math.max(1, ...bySchool.map((r) => r.value));
  const bars = (rows: { label: string; value: number }[], max: number) => (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_3.5rem] items-center gap-3 text-xs">
          <span className="truncate text-fg">{r.label}</span>
          <span className="h-2 overflow-hidden rounded-pill bg-surface-muted">
            <span className="block h-full rounded-pill bg-ai" style={{ width: `${Math.round((r.value / max) * 100)}%` }} />
          </span>
          <span className="tabular text-right text-fg-muted">{formatNumber(r.value)}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <Card title="Usage this month" icon={BarChart3} subtitle={`${formatNumber(total)} requests · about Rs ${formatNumber(Math.round(total * 0.35))} estimated cost (sample figures)`} className="p-card" wrapHeader>
      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-label="By feature">
          <p className="mb-3 text-2xs font-semibold uppercase tracking-wide text-fg-muted">By feature</p>
          {bars(byFeature, top)}
        </section>
        <section aria-label="Top schools">
          <p className="mb-3 text-2xs font-semibold uppercase tracking-wide text-fg-muted">Top schools</p>
          {bars(bySchool, topSchool)}
        </section>
      </div>
    </Card>
  );
}

export function AiSection() {
  const on = usePlatformField("ai.enabled");
  return (
    <>
      <PlatformSectionHeading section="ai" />
      <SettingsCard title="AI switch" icon={Sparkles} subtitle="The kill switch for every school.">
        <PlatformField field="ai.enabled">
          {!on.value && (
            <div className="mt-3 rounded-tile border border-border bg-surface-muted/50 p-3">
              <p className="mb-2 text-2xs font-semibold uppercase tracking-wide text-fg-muted">What schools will see</p>
              <AiUnavailable />
            </div>
          )}
        </PlatformField>
      </SettingsCard>
      {!on.current && (
        <Callout tone="warning" icon={Sparkles} title="AI is off for every school">
          Every ✨ feature is hidden or shows “AI features are temporarily unavailable”. Turn the switch on to bring them back.
        </Callout>
      )}
      <SettingsCard title="Provider" icon={Cpu} subtitle="Real AI calls are made by the server only. Nothing here reaches the browser.">
        <PlatformField field="ai.provider" />
        <PlatformField field="ai.model" mono />
        <PlatformField field="ai.apiKey" />
        <PlatformField field="ai.region" />
      </SettingsCard>
      <FeaturesCard />
      <SettingsCard title="Privacy" icon={ShieldCheck} subtitle="What may reach the AI, and what happens to its answers.">
        <PlatformField field="ai.neverSendContacts" />
        <PlatformField field="ai.anonymiseNames" />
        <PlatformField field="ai.schoolsCanTurnOff" />
        <PlatformField field="ai.suggestionsOnly" />
        <PlatformField field="ai.logRetentionDays" />
      </SettingsCard>
      <UsageCard />
      <p className="flex items-center gap-2 text-xs text-fg-muted">
        <Lock aria-hidden className="h-4 w-4" />
        Order of checks: this switch, then the school's plan, then the school's own AI setting, then each feature.
      </p>
    </>
  );
}
