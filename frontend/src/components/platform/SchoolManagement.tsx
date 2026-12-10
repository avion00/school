/**
 * The Super Admin's controls on a school's page: edit everything about the
 * school, see and jump to its people, and close or delete it.
 */
import { useEffect, useState } from "react";
import { Archive, ArrowRight, GraduationCap, HeartHandshake, KeyRound, Pencil, RotateCcw, Trash2, UsersRound } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { usePlatformCan } from "@/components/platform/usePlatformCan";
import { usePlatformActions } from "@/hooks/usePlatform";
import { usePlatformDirectory } from "@/hooks/usePlatformDirectory";
import { formatNumber } from "@/lib/format";
import { MODULE_LABEL } from "@/lib/tenancy/modules";
import { schoolToEdit, validateSchoolEdit, type SchoolEdit } from "@/services/platform/platformService";
import { platformState } from "@/services/platform/platformStore";
import type { PeopleKind } from "@/services/platform/directoryService";
import { MODULE_KEYS, type ModuleKey, type School, type SchoolStatus } from "@/types/tenancy";

const ALWAYS: ModuleKey[] = ["dashboard", "users", "settings"];

const STATUS_OPTIONS: { value: SchoolStatus; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "trial", label: "Trial" },
  { value: "suspended", label: "Suspended" },
  { value: "archived", label: "Archived" },
];

const message = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong.");

export function EditSchoolDialog({ school, onClose }: { school: School; onClose: () => void }) {
  const plans = platformState().plans;
  const { update } = usePlatformActions();
  const [values, setValues] = useState<SchoolEdit>(() => schoolToEdit(school));
  const [tried, setTried] = useState(false);
  const [errors, setErrors] = useState<ReturnType<typeof validateSchoolEdit>>({});
  useEffect(() => {
    if (tried) setErrors(validateSchoolEdit(school.id, values));
  }, [tried, values, school.id]);
  const set = <K extends keyof SchoolEdit>(key: K, value: SchoolEdit[K]) => setValues((v) => ({ ...v, [key]: value }));
  const setLimit = (key: keyof SchoolEdit["limits"], raw: string) => set("limits", { ...values.limits, [key]: raw === "" ? Number.NaN : Math.floor(Number(raw)) });
  const plan = plans.find((p) => p.id === values.planId) ?? plans[0];

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (Object.keys(validateSchoolEdit(school.id, values)).length) return;
    update.mutate(
      { id: school.id, input: values },
      {
        onSuccess: (next) => {
          toast.success(`${next.name} saved.`);
          onClose();
        },
        onError: (error) => toast.error(message(error)),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogTitle>Edit {school.name}</DialogTitle>
        <DialogDescription>Changes apply at once for everyone in the school.</DialogDescription>
        <form id="edit-school" className="space-y-6" onSubmit={save} noValidate>
          <section className="grid gap-4 sm:grid-cols-2">
            <FormField label="School name" required error={errors.name}>
              <Input value={values.name} onChange={(e) => set("name", e.target.value)} />
            </FormField>
            <FormField label="Short name" required error={errors.shortName}>
              <Input value={values.shortName} onChange={(e) => set("shortName", e.target.value)} />
            </FormField>
            <FormField label="Web address name" required error={errors.slug} hint={`${values.slug || "name"}.${platformState().settings.baseDomain}`}>
              <Input value={values.slug} onChange={(e) => set("slug", e.target.value.toLowerCase())} />
            </FormField>
            <FormField label="School code" required error={errors.code}>
              <Input value={values.code} onChange={(e) => set("code", e.target.value.toUpperCase())} maxLength={8} />
            </FormField>
            <FormField label="Plan" required error={errors.planId}>
              <PremiumSelect
                value={values.planId}
                onChange={(id) => {
                  const next = plans.find((p) => p.id === id);
                  setValues((v) => ({ ...v, planId: id, ...(next && { modules: [...next.modules], limits: { ...next.limits } }) }));
                }}
                options={plans.map((p) => ({ value: p.id, label: p.name }))}
              />
            </FormField>
            <FormField label="Status" required>
              <PremiumSelect value={values.status} onChange={(v) => set("status", v as SchoolStatus)} options={STATUS_OPTIONS} />
            </FormField>
            {values.status === "trial" && (
              <FormField label="Trial ends" required error={errors.trialEndsAt}>
                <Input type="date" value={values.trialEndsAt} onChange={(e) => set("trialEndsAt", e.target.value)} />
              </FormField>
            )}
            <FormField label="Time zone" required error={errors.timezone}>
              <Input value={values.timezone} onChange={(e) => set("timezone", e.target.value)} />
            </FormField>
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-fg">Limits</h3>
            <div className="grid gap-4 sm:grid-cols-4">
              {(
                [
                  ["students", "Students"],
                  ["staff", "Staff"],
                  ["smsPerMonth", "SMS a month"],
                  ["storageMb", "Storage (MB)"],
                ] as const
              ).map(([key, label]) => (
                <FormField key={key} label={label}>
                  <Input type="number" min={0} inputMode="numeric" value={Number.isNaN(values.limits[key]) ? "" : values.limits[key]} onChange={(e) => setLimit(key, e.target.value)} />
                </FormField>
              ))}
            </div>
            {errors.limits && <p className="text-xs text-danger">{errors.limits}</p>}
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-fg">Modules</h3>
            <p className="text-xs text-fg-muted">The {plan.name} plan includes the ones you can switch on. Change the plan for more.</p>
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
          </section>
        </form>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" shape="pill" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="edit-school" shape="pill" loading={update.isPending}>
            Save changes
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function EditSchoolButton({ school, size = "default" }: { school: School; size?: "xs" | "default" }) {
  const [open, setOpen] = useState(false);
  if (!usePlatformCan("platform.schools.edit")) return null;
  return (
    <>
      <Button size={size} variant="outline" shape="pill" onClick={() => setOpen(true)}>
        <Pencil aria-hidden />
        Edit
      </Button>
      {open && <EditSchoolDialog school={school} onClose={() => setOpen(false)} />}
    </>
  );
}

const PEOPLE: { kind: PeopleKind; label: string; icon: typeof UsersRound; to: string }[] = [
  { kind: "students", label: "Students", icon: GraduationCap, to: "/platform/students" },
  { kind: "teachers", label: "Teachers", icon: UsersRound, to: "/platform/teachers" },
  { kind: "parents", label: "Parents", icon: HeartHandshake, to: "/platform/parents" },
  { kind: "users", label: "Login accounts", icon: KeyRound, to: "/platform/users" },
];

function PeopleLink({ schoolId, kind, label, icon: Icon, to }: (typeof PEOPLE)[number] & { schoolId: string }) {
  const query = usePlatformDirectory(kind, schoolId);
  return (
    <Link
      to={`${to}?school=${schoolId}`}
      className="group flex items-center gap-3 rounded-tile border border-border bg-surface px-4 py-3 transition-colors duration-fast hover:border-primary/40 hover:bg-surface-muted"
    >
      <Icon aria-hidden className="h-5 w-5 shrink-0 text-fg-muted" />
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-fg-muted">{label}</span>
        <span className="block text-lg font-semibold tabular-nums text-fg">{query.data ? formatNumber(query.data.rows.length) : "—"}</span>
      </span>
      <ArrowRight aria-hidden className="h-4 w-4 text-fg-muted transition-transform duration-fast group-hover:translate-x-0.5" />
    </Link>
  );
}

/** The school's people, each count opening the directory for this school. */
export function SchoolPeopleCard({ school }: { school: School }) {
  if (!usePlatformCan("platform.schools.manage")) return null;
  return (
    <Card title="People" subtitle="Open a list to view, edit or remove anyone in this school" icon={UsersRound}>
      <div className="mb-card-body grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {PEOPLE.map((p) => (
          <PeopleLink key={p.kind} schoolId={school.id} {...p} />
        ))}
      </div>
    </Card>
  );
}

/** Archive (sign-in off, data kept), restore, or delete for good. */
export function SchoolDangerZone({ school }: { school: School }) {
  const { archive, restore, remove } = usePlatformActions();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState<"archive" | "delete" | null>(null);
  if (!usePlatformCan("platform.schools.delete")) return null;
  const archived = school.status === "archived";

  const run = () => {
    if (confirm === "archive")
      archive.mutate(school.id, {
        onSuccess: () => {
          setConfirm(null);
          toast.success(`${school.name} archived.`);
        },
        onError: (e) => toast.error(message(e)),
      });
    if (confirm === "delete")
      remove.mutate(school.id, {
        onSuccess: () => {
          setConfirm(null);
          toast.success(`${school.name} deleted.`);
          navigate("/platform/schools", { replace: true });
        },
        onError: (e) => toast.error(message(e)),
      });
  };

  return (
    <Card title="Danger zone" subtitle="Closing or deleting a school affects everyone in it">
      <div className="mb-card-body divide-y divide-border">
        <div className="flex flex-wrap items-center gap-3 pb-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-fg">{archived ? "Restore this school" : "Archive this school"}</p>
            <p className="text-xs text-fg-muted">{archived ? "Sign-in comes back on and the school works again." : "Nobody can sign in. All of its data is kept and it can be restored."}</p>
          </div>
          {archived ? (
            <Button
              variant="soft"
              shape="pill"
              loading={restore.isPending}
              onClick={() =>
                restore.mutate(school.id, { onSuccess: () => toast.success(`${school.name} restored.`), onError: (e) => toast.error(message(e)) })
              }
            >
              <RotateCcw aria-hidden />
              Restore
            </Button>
          ) : (
            <Button variant="outline" shape="pill" onClick={() => setConfirm("archive")}>
              <Archive aria-hidden />
              Archive
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-fg">Delete this school</p>
            <p className="text-xs text-fg-muted">Removes the school and every record in it: students, staff, parents, fees, results and accounts. This can't be undone.</p>
          </div>
          <Button variant="danger" shape="pill" onClick={() => setConfirm("delete")}>
            <Trash2 aria-hidden />
            Delete school
          </Button>
        </div>
      </div>
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        variant="danger"
        title={confirm === "delete" ? `Delete ${school.name} for good?` : `Archive ${school.name}?`}
        description={
          confirm === "delete"
            ? `Every record in the school is deleted and can't be recovered. Type ${school.code} to confirm.`
            : `Nobody in the school can sign in until it is restored. Type ${school.code} to confirm.`
        }
        confirmText={school.code}
        confirmLabel={confirm === "delete" ? "Delete school" : "Archive school"}
        loading={archive.isPending || remove.isPending}
        onConfirm={run}
      />
    </Card>
  );
}
