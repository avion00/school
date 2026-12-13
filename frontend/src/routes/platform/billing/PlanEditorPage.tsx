/**
 * Plans & Billing › a plan: create or edit it. Modules and limits apply to
 * every school on the plan at once (confirmed); a price change applies at each
 * school's next renewal and asks for the 2-step code.
 */
import { useEffect, useMemo, useState } from "react";
import { Archive, Eye, Layers, ListChecks, Sparkles, Tag, Trash2, Wallet } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { UnsavedChangesBar } from "@/components/ui/UnsavedChangesBar";
import { BillingPage } from "@/components/platform/billing/BillingPage";
import { PlanCard } from "@/components/platform/billing/PlanCard";
import { FEATURE_WORDS, PRICING_MODEL_WORDS, billingPaths } from "@/components/platform/billing/meta";
import { useCodeGate } from "@/components/platform/useCodeGate";
import { usePlatformCan } from "@/components/platform/usePlatformCan";
import { useBillingActions, useBillingPlan, useBillingPlans } from "@/hooks/useBilling";
import { ALWAYS_ON } from "@/lib/billing/sync";
import { monthlyFromYearly } from "@/lib/billing/pricing";
import { moneyInput, parseMoney } from "@/lib/finance/money";
import { formatMoney } from "@/lib/format";
import { FEATURE_LABEL, MODULE_LABEL } from "@/lib/tenancy/modules";
import { validatePlan, type PlanInput } from "@/services/platform/billingService";
import type { Plan, PlanFeatureKey, PlanLimits, PlanStatus, PricingModel } from "@/types/billing";
import { UNLIMITED } from "@/types/billing";
import { MODULE_KEYS, type ModuleKey, type PlanFeature } from "@/types/tenancy";

/** Money fields are typed text until saved. */
interface Draft {
  plan: PlanInput;
  yearly: string;
  monthly: string;
  perStudent: string;
  setup: string;
  custom: boolean;
  offerMonthly: boolean;
}

const BLANK_PLAN: PlanInput = {
  code: "", name: "", tagline: "", status: "hidden", sortOrder: 10, trialDays: 30,
  pricing: { model: "flat-plus-per-student", yearlyPrice: 0, includedStudents: 300, perStudentPrice: 6_000 },
  modules: [...ALWAYS_ON, "students", "teachers", "attendance"], excludedFeatures: ["communication.campaigns", "reports.builder"],
  limits: { students: 300, staff: 30, smsPerMonth: 2_000, storageGb: 5 },
  features: { brandedParentApp: false, aiAssistant: false, attendanceDevices: false, advancedReports: false, prioritySupport: false },
};

const toDraft = (plan: PlanInput): Draft => ({
  plan: structuredClone(plan),
  yearly: plan.pricing.yearlyPrice ? moneyInput(plan.pricing.yearlyPrice) : "",
  monthly: plan.pricing.monthlyPrice !== undefined ? moneyInput(plan.pricing.monthlyPrice) : "",
  perStudent: plan.pricing.perStudentPrice ? moneyInput(plan.pricing.perStudentPrice) : "",
  setup: plan.pricing.setupFee ? moneyInput(plan.pricing.setupFee) : "",
  custom: plan.pricing.yearlyPrice === null,
  offerMonthly: plan.pricing.monthlyPrice !== undefined,
});

/** The plan the draft describes (money parsed). */
function fromDraft(d: Draft): PlanInput {
  const yearly = d.custom ? null : (parseMoney(d.yearly) ?? 0);
  const monthly = d.offerMonthly && !d.custom ? (parseMoney(d.monthly) ?? (yearly ? monthlyFromYearly(yearly) : 0)) : undefined;
  const perStudent = parseMoney(d.perStudent) ?? undefined;
  const setup = parseMoney(d.setup) ?? undefined;
  const pricing: Plan["pricing"] = { model: d.plan.pricing.model, yearlyPrice: yearly, includedStudents: d.plan.pricing.includedStudents };
  if (monthly !== undefined) pricing.monthlyPrice = monthly;
  if (perStudent) pricing.perStudentPrice = perStudent;
  if (setup) pricing.setupFee = setup;
  return { ...d.plan, pricing, highlight: d.plan.highlight?.trim() || undefined };
}

const LIMITS: { key: keyof PlanLimits; label: string; step: number; suffix?: string }[] = [
  { key: "students", label: "Students", step: 50 },
  { key: "staff", label: "Staff", step: 5 },
  { key: "smsPerMonth", label: "SMS per month", step: 500 },
  { key: "storageGb", label: "Storage", step: 5, suffix: "GB" },
];

const SECTION_FEATURES: PlanFeature[] = ["communication.campaigns", "reports.builder"];

export function PlanEditorPage() {
  const { id = "new" } = useParams();
  const isNew = id === "new";
  const query = useBillingPlan(isNew ? null : id);
  const subscribers = useBillingPlans().data?.find((p) => p.plan.id === id)?.subscribers ?? 0;
  const saved = isNew ? BLANK_PLAN : query.data;
  if (!isNew && query.isPending) return <PageSkeleton variant="form" />;
  if (!saved) {
    return (
      <BillingPage title="Plan" crumbs={[{ label: "Plans", to: billingPaths.plans() }, { label: "Not found" }]}>
        <Card>
          <EmptyState icon={Layers} title="That plan doesn't exist" />
        </Card>
      </BillingPage>
    );
  }
  return <Editor key={isNew ? "new" : `${saved.id}:${"updatedAt" in saved ? saved.updatedAt : ""}`} saved={saved} isNew={isNew} subscribers={subscribers} />;
}

function Editor({ saved, isNew, subscribers }: { saved: PlanInput; isNew: boolean; subscribers: number }) {
  const navigate = useNavigate();
  const canManage = usePlatformCan("platform.plans.manage");
  const { savePlan, removePlan, setPlanStatus } = useBillingActions();
  const gate = useCodeGate();
  const [draft, setDraft] = useState<Draft>(() => toDraft(saved));
  const [tried, setTried] = useState(false);
  const [confirm, setConfirm] = useState<"access" | "remove" | null>(null);
  const initial = useMemo(() => JSON.stringify(fromDraft(toDraft(saved))), [saved]);
  const current = fromDraft(draft);
  const dirty = JSON.stringify(current) !== initial;
  const errors = tried ? validatePlan(current) : {};
  useEffect(() => {
    if (!dirty) setTried(false);
  }, [dirty]);

  const set = (patch: Partial<PlanInput>) => setDraft((d) => ({ ...d, plan: { ...d.plan, ...patch } }));
  const setText = (patch: Partial<Omit<Draft, "plan">>) => setDraft((d) => ({ ...d, ...patch }));
  const toggleModule = (m: ModuleKey, on: boolean) => set({ modules: on ? [...new Set([...draft.plan.modules, m])] : draft.plan.modules.filter((x) => x !== m) });
  const toggleSection = (f: PlanFeature, on: boolean) => set({ excludedFeatures: on ? draft.plan.excludedFeatures.filter((x) => x !== f) : [...new Set([...draft.plan.excludedFeatures, f])] });
  const unlimited = draft.plan.limits.students >= UNLIMITED;

  const before = JSON.parse(initial) as PlanInput;
  const priceChanged = !isNew && JSON.stringify(before.pricing) !== JSON.stringify(current.pricing);
  const accessChanged = !isNew && JSON.stringify([before.modules, before.limits, before.excludedFeatures]) !== JSON.stringify([current.modules, current.limits, current.excludedFeatures]);

  const commit = () =>
    savePlan.mutate(current, {
      onSuccess: (plan) => {
        toast.success(isNew ? `${plan.name} created.` : `${plan.name} saved.`);
        if (isNew) navigate(billingPaths.plan(plan.id), { replace: true });
      },
      onError: (e) => toast.error(e.message),
    });

  const save = () => {
    setTried(true);
    if (Object.keys(validatePlan(current)).length) return void toast.error("Check the highlighted fields.");
    const afterAccess = () => (priceChanged && subscribers ? gate.ask(`Change the price of ${current.name} for ${subscribers} schools`, commit) : commit());
    if (accessChanged && subscribers) setConfirm("access");
    else afterAccess();
  };

  const remove = () =>
    removePlan.mutate(saved.id!, {
      onSuccess: (r) => {
        setConfirm(null);
        toast.success(r === "archived" ? `${saved.name} archived. Schools on it keep it until they change plan.` : `${saved.name} deleted.`);
        navigate(billingPaths.plans());
      },
      onError: (e) => toast.error(e.message),
    });

  const readOnly = !canManage;
  const field = (disabled = readOnly) => ({ disabled });

  return (
    <BillingPage
      title={isNew ? "New plan" : saved.name}
      description={isNew ? "Modules, limits and price. New plans start hidden until you show them." : `${subscribers === 1 ? "1 school is" : `${subscribers} schools are`} on this plan.`}
      crumbs={[{ label: "Plans & Billing", to: billingPaths.overview() }, { label: "Plans", to: billingPaths.plans() }, { label: isNew ? "New plan" : saved.name }]}
      actions={
        !isNew &&
        canManage && (
          <>
            {saved.status !== "archived" && (
              <Button variant="outline" shape="pill" onClick={() => setPlanStatus.mutate({ planId: saved.id!, status: saved.status === "active" ? "hidden" : "active" }, { onSuccess: (p) => toast.success(p.status === "active" ? `${p.name} is on the public list.` : `${p.name} is hidden from the public list.`) })}>
                <Eye aria-hidden />
                {saved.status === "active" ? "Hide from list" : "Show on list"}
              </Button>
            )}
            {saved.status === "archived" ? (
              <Button variant="outline" shape="pill" onClick={() => setPlanStatus.mutate({ planId: saved.id!, status: "hidden" }, { onSuccess: () => toast.success("Restored as hidden.") })}>
                Restore
              </Button>
            ) : (
              <Button variant="outline" shape="pill" onClick={() => setConfirm("remove")}>
                {subscribers ? <Archive aria-hidden /> : <Trash2 aria-hidden />}
                {subscribers ? "Archive" : "Delete"}
              </Button>
            )}
          </>
        )
      }
    >
      {readOnly && <Callout tone="info">You can look at plans; changing them needs the plans permission.</Callout>}
      <div className="grid gap-grid xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-grid">
          <Card title="Basics" icon={Tag}>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Name" required error={errors.name}>
                <Input {...field()} value={draft.plan.name} onChange={(e) => set({ name: e.target.value })} />
              </FormField>
              <FormField label="Code" required error={errors.code} hint="Short and stable, e.g. STANDARD.">
                <Input {...field()} value={draft.plan.code} onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "") })} className="font-mono" />
              </FormField>
              <FormField label="Tagline" className="sm:col-span-2">
                <Input {...field()} value={draft.plan.tagline} onChange={(e) => set({ tagline: e.target.value })} />
              </FormField>
              <FormField label="Badge" hint='Optional, e.g. "Most popular".'>
                <Input {...field()} value={draft.plan.highlight ?? ""} onChange={(e) => set({ highlight: e.target.value })} />
              </FormField>
              <FormField label="Trial days" error={errors.trialDays}>
                <NumberStepper label="Trial days" value={draft.plan.trialDays} min={0} max={90} step={1} onChange={(v) => set({ trialDays: v })} disabled={readOnly} />
              </FormField>
              <FormField label="Shown as" className="sm:col-span-2">
                <SegmentedControl
                  ariaLabel="Shown as"
                  semantics="radio"
                  value={draft.plan.status}
                  onChange={(v) => set({ status: v as PlanStatus })}
                  options={[
                    { value: "active", label: "On the public list", disabled: readOnly },
                    { value: "hidden", label: "Hidden", disabled: readOnly },
                    { value: "archived", label: "Archived", disabled: readOnly },
                  ]}
                />
              </FormField>
            </div>
          </Card>

          <Card title="Price" icon={Wallet}>
            <div className="space-y-4">
              <SegmentedControl
                ariaLabel="Pricing model"
                semantics="radio"
                value={draft.plan.pricing.model}
                onChange={(v) => set({ pricing: { ...draft.plan.pricing, model: v as PricingModel } })}
                options={(Object.keys(PRICING_MODEL_WORDS) as PricingModel[]).map((m) => ({ value: m, label: PRICING_MODEL_WORDS[m], disabled: readOnly }))}
              />
              {draft.plan.pricing.model !== "per-student" && (
                <RuleToggleRow title="Custom price" description="No list price: agreed with each school (Enterprise)." checked={draft.custom} onCheckedChange={(on) => setText({ custom: on, offerMonthly: on ? false : draft.offerMonthly })} />
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                {draft.plan.pricing.model !== "per-student" && !draft.custom && (
                  <FormField label="Price per year (Rs)" required error={errors.price}>
                    <Input {...field()} inputMode="decimal" value={draft.yearly} onChange={(e) => setText({ yearly: e.target.value })} />
                  </FormField>
                )}
                {draft.plan.pricing.model !== "flat" && (
                  <FormField label={draft.plan.pricing.model === "per-student" ? "Price per student per year (Rs)" : "Each extra student per year (Rs)"} required={draft.plan.pricing.model === "per-student"} error={draft.plan.pricing.model === "per-student" ? errors.price : undefined}>
                    <Input {...field()} inputMode="decimal" value={draft.perStudent} onChange={(e) => setText({ perStudent: e.target.value })} />
                  </FormField>
                )}
                {draft.plan.pricing.model === "flat-plus-per-student" && (
                  <FormField label="Students included">
                    <NumberStepper label="Students included" value={draft.plan.pricing.includedStudents} min={0} max={UNLIMITED} step={50} onChange={(v) => set({ pricing: { ...draft.plan.pricing, includedStudents: v } })} disabled={readOnly} />
                  </FormField>
                )}
                <FormField label="Setup fee (Rs)" hint="Optional, charged once.">
                  <Input {...field()} inputMode="decimal" value={draft.setup} onChange={(e) => setText({ setup: e.target.value })} />
                </FormField>
              </div>
              {!draft.custom && (
                <>
                  <RuleToggleRow
                    title="Offer monthly billing"
                    description={`Suggested: yearly × 1.15 ÷ 12${current.pricing.yearlyPrice ? ` = ${formatMoney(monthlyFromYearly(current.pricing.yearlyPrice))}` : ""}.`}
                    checked={draft.offerMonthly}
                    onCheckedChange={(on) => setText({ offerMonthly: on, monthly: on && current.pricing.yearlyPrice ? moneyInput(monthlyFromYearly(current.pricing.yearlyPrice)) : draft.monthly })}
                  />
                  {draft.offerMonthly && (
                    <FormField label="Price per month (Rs)" className="sm:max-w-xs">
                      <Input {...field()} inputMode="decimal" value={draft.monthly} onChange={(e) => setText({ monthly: e.target.value })} />
                    </FormField>
                  )}
                </>
              )}
              {priceChanged && subscribers > 0 && <Callout tone="warning">The new price applies to the {subscribers} schools on this plan from their next renewal. You'll be asked for your 2-step code.</Callout>}
            </div>
          </Card>

          <Card title="Limits" icon={ListChecks} actions={<span className="text-xs text-fg-muted">{errors.limits}</span>}>
            <RuleToggleRow
              title="No limits"
              description="Unlimited students, staff, SMS and storage."
              checked={unlimited}
              onCheckedChange={(on) => set({ limits: on ? { students: UNLIMITED, staff: UNLIMITED, smsPerMonth: UNLIMITED, storageGb: UNLIMITED } : { ...BLANK_PLAN.limits } })}
            />
            {!unlimited && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {LIMITS.map((l) => (
                  <FormField key={l.key} label={l.label}>
                    <NumberStepper label={l.label} value={draft.plan.limits[l.key] ?? 0} min={0} max={UNLIMITED - 1} step={l.step} suffix={l.suffix} onChange={(v) => set({ limits: { ...draft.plan.limits, [l.key]: v } })} disabled={readOnly} />
                  </FormField>
                ))}
              </div>
            )}
            {accessChanged && subscribers > 0 && <Callout className="mt-4" tone="warning">Limits and modules change for the {subscribers} schools on this plan as soon as you save.</Callout>}
          </Card>

          <Card title="Modules" icon={Layers} subtitle="Dashboard, users and settings are always on." actions={<span className="text-xs text-danger">{errors.modules}</span>}>
            <div className="grid gap-x-6 sm:grid-cols-2">
              {MODULE_KEYS.filter((m) => !ALWAYS_ON.includes(m)).map((m) => (
                <RuleToggleRow key={m} divided title={MODULE_LABEL[m]} checked={draft.plan.modules.includes(m)} onCheckedChange={(on) => !readOnly && toggleModule(m, on)} />
              ))}
              {SECTION_FEATURES.map((f) => (
                <RuleToggleRow
                  key={f}
                  divided
                  title={FEATURE_LABEL[f]}
                  description={draft.plan.modules.includes(f.split(".")[0] as ModuleKey) ? undefined : "Needs its module."}
                  checked={!draft.plan.excludedFeatures.includes(f)}
                  onCheckedChange={(on) => !readOnly && toggleSection(f, on)}
                />
              ))}
            </div>
          </Card>

          <Card title="Features" icon={Sparkles}>
            <div className="grid gap-x-6 sm:grid-cols-2">
              {(Object.keys(FEATURE_WORDS) as PlanFeatureKey[]).map((f) => (
                <RuleToggleRow key={f} divided title={FEATURE_WORDS[f]} checked={draft.plan.features[f]} onCheckedChange={(on) => !readOnly && set({ features: { ...draft.plan.features, [f]: on } })} />
              ))}
            </div>
          </Card>
        </div>
        <aside className="space-y-3 xl:sticky xl:top-4 xl:self-start">
          <p className="text-xs font-medium uppercase tracking-wide text-fg-muted">Preview</p>
          <PlanCard plan={{ ...current, id: saved.id ?? "new", updatedAt: "", name: current.name || "Plan name", tagline: current.tagline || "A short line about who it's for." }} />
        </aside>
      </div>

      <UnsavedChangesBar visible={canManage && (dirty || isNew)} onDiscard={() => (isNew ? navigate(billingPaths.plans()) : setDraft(toDraft(saved)))} onSave={save} saving={savePlan.isPending} saveLabel={isNew ? "Create plan" : "Save plan"} />
      {gate.dialog}
      <ConfirmDialog
        open={confirm === "access"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Change ${current.name} for ${subscribers} schools?`}
        description="Their modules and limits change straight away. Schools over a new limit keep their records but can't add more."
        confirmLabel="Save changes"
        onConfirm={() => {
          setConfirm(null);
          if (priceChanged) gate.ask(`Change the price of ${current.name} for ${subscribers} schools`, commit);
          else commit();
        }}
      />
      <ConfirmDialog
        open={confirm === "remove"}
        onOpenChange={(o) => !o && setConfirm(null)}
        variant="danger"
        title={subscribers ? `Archive ${saved.name}?` : `Delete ${saved.name}?`}
        description={subscribers ? `${subscribers} schools are on it, so it is archived instead of deleted: they keep it until they change plan, and nobody new can choose it.` : "Nobody is on this plan. It is removed for good."}
        confirmLabel={subscribers ? "Archive plan" : "Delete plan"}
        loading={removePlan.isPending}
        onConfirm={remove}
      />
    </BillingPage>
  );
}
