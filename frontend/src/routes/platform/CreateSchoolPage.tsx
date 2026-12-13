/** A first, minimal "create school" form. The full wizard comes in the next step. */
import { useEffect, useState } from "react";
import { CircleCheck, Copy } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { CredentialCard } from "@/components/auth/CredentialPanel";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { usePlatformActions } from "@/hooks/usePlatform";
import { withTenant } from "@/lib/tenancy/context";
import { MODULE_LABEL } from "@/lib/tenancy/modules";
import { schoolProfileNow } from "@/services/schoolProfileService";
import { validateNewSchool, type CreatedSchoolResult, type NewSchoolInput } from "@/services/platform/platformService";
import { platformValue } from "@/services/platform/platformSettingsStore";
import { platformState } from "@/services/platform/platformStore";
import type { SchoolDocumentProfile } from "@/types/reports";
import { MODULE_KEYS, type ModuleKey } from "@/types/tenancy";

/** Every school has these. */
const ALWAYS: ModuleKey[] = ["dashboard", "users", "settings"];

const slugFrom = (name: string) => name.trim().toLowerCase().replace(/\s+.*$/, "").replace(/[^a-z0-9-]/g, "").slice(0, 30);

export function CreateSchoolPage() {
  const plans = platformState().plans;
  const { create } = usePlatformActions();
  // The trial plan from Platform Settings → Defaults for New Schools.
  const start = plans.find((p) => p.id === platformValue("defaults.trialPlan")) ?? plans[0];
  const [values, setValues] = useState<NewSchoolInput>({ name: "", slug: "", code: "", planId: start.id, modules: [...start.modules], adminName: "", adminPhone: "", adminEmail: "" });
  const [tried, setTried] = useState(false);
  // The school's letterhead is read when it is made: reading it during a render would switch schools mid-draw.
  const [done, setDone] = useState<(CreatedSchoolResult & { profile: SchoolDocumentProfile }) | null>(null);
  // Checked after drawing: whether an email is free means looking through every school.
  const [errors, setErrors] = useState<ReturnType<typeof validateNewSchool>>({});
  useEffect(() => {
    if (tried) setErrors(validateNewSchool(values));
  }, [tried, values]);
  const set = <K extends keyof NewSchoolInput>(key: K, value: NewSchoolInput[K]) => setValues((v) => ({ ...v, [key]: value }));
  const plan = plans.find((p) => p.id === values.planId) ?? plans[0];

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (Object.keys(validateNewSchool(values)).length) return;
    create.mutate(values, {
      onSuccess: (result) => setDone({ ...result, profile: withTenant(result.school.id, () => schoolProfileNow()) }),
      onError: (error) => toast.error(error instanceof Error ? error.message : "Couldn't create the school."),
    });
  };

  if (done) {
    return (
      <div className="space-y-grid">
        <PageHeader title="School created" breadcrumbs={[{ label: "Schools", to: "/platform/schools" }, { label: done.school.name }]} />
        <Card>
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <CircleCheck aria-hidden className="h-12 w-12 text-success" />
            <h2 className="text-lg font-semibold text-fg">{done.school.name} is ready</h2>
            <p className="max-w-md text-sm text-fg-muted">
              It starts with the platform's templates and no records. Give the School Admin the sign-in details below.
            </p>
            <p className="break-all rounded-tile bg-surface-muted px-4 py-2 font-mono text-sm text-fg">{done.address}</p>
            <p className="text-sm text-fg-muted">
              School code <span className="font-mono font-semibold text-fg">{done.school.code}</span>
            </p>
            <section aria-label="School Admin account" className="w-full max-w-lg space-y-3 px-card text-left">
              <h3 className="text-sm font-semibold text-fg">School Admin account</h3>
              <CredentialCard credentials={[done.credential]} profile={done.profile} target={{ schoolId: done.school.id }} />
            </section>
            <div className="flex flex-wrap justify-center gap-3">
              <Button
                variant="outline-primary"
                shape="pill"
                onClick={() => void navigator.clipboard?.writeText(done.address).then(() => toast.success("Link copied."), () => toast.error("Couldn't copy the link."))}
              >
                <Copy aria-hidden />
                Copy link
              </Button>
              <Button asChild shape="pill">
                <Link to={`/platform/schools/${done.school.id}`}>Open school page</Link>
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <form className="space-y-grid" onSubmit={submit} noValidate>
      <PageHeader title="Create school" breadcrumbs={[{ label: "Schools", to: "/platform/schools" }, { label: "Create school" }]} />
      <Card title="School">
        <div className="mb-card-body grid gap-4 sm:grid-cols-2">
          <FormField label="School name" required error={errors.name}>
            <Input value={values.name} onChange={(e) => setValues((v) => ({ ...v, name: e.target.value, slug: !v.slug || v.slug === slugFrom(v.name) ? slugFrom(e.target.value) : v.slug }))} />
          </FormField>
          <FormField label="Web address name" required error={errors.slug} hint={`${values.slug || "name"}.${platformState().settings.baseDomain}`}>
            <Input value={values.slug} onChange={(e) => set("slug", e.target.value.toLowerCase())} />
          </FormField>
          <FormField label="School code" required error={errors.code} hint="Its letters end every username, for example ABC04">
            <Input value={values.code} onChange={(e) => set("code", e.target.value.toUpperCase())} maxLength={8} />
          </FormField>
          <FormField label="Plan" required error={errors.planId}>
            <PremiumSelect
              value={values.planId}
              onChange={(id) => setValues((v) => ({ ...v, planId: id, modules: [...(plans.find((p) => p.id === id)?.modules ?? [])] }))}
              options={plans.map((p) => ({ value: p.id, label: p.name }))}
            />
          </FormField>
        </div>
      </Card>
      <Card title="Modules" subtitle="What the school can use, within its plan">
        <div className="mb-card-body space-y-2">
          <div className="grid gap-2 sm:grid-cols-3">
            {MODULE_KEYS.map((m) => (
              <label key={m} className="flex items-center gap-2.5 text-sm text-fg">
                <Checkbox
                  checked={ALWAYS.includes(m) || values.modules.includes(m)}
                  disabled={ALWAYS.includes(m) || !plan.modules.includes(m)}
                  onCheckedChange={(on) => set("modules", on === true ? [...values.modules, m] : values.modules.filter((x) => x !== m))}
                />
                {MODULE_LABEL[m]}
              </label>
            ))}
          </div>
          {errors.modules && <p className="text-xs text-danger">{errors.modules}</p>}
        </div>
      </Card>
      <Card title="School Admin account" subtitle="Their username and a temporary password are made automatically">
        <div className="mb-card-body grid gap-4 sm:grid-cols-3">
          <FormField label="Name" required error={errors.adminName}>
            <Input value={values.adminName} onChange={(e) => set("adminName", e.target.value)} />
          </FormField>
          <FormField label="Mobile" required error={errors.adminPhone}>
            <Input value={values.adminPhone} onChange={(e) => set("adminPhone", e.target.value)} inputMode="tel" placeholder="98XXXXXXXX" />
          </FormField>
          <FormField label="Email" required error={errors.adminEmail}>
            <Input type="email" value={values.adminEmail} onChange={(e) => set("adminEmail", e.target.value)} />
          </FormField>
        </div>
      </Card>
      <div className="flex justify-end gap-2">
        <Button asChild variant="ghost" shape="pill">
          <Link to="/platform/schools">Cancel</Link>
        </Button>
        <Button type="submit" shape="pill" size="lg" loading={create.isPending}>
          Create school
        </Button>
      </div>
    </form>
  );
}
