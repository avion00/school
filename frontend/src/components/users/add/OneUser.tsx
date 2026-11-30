import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, MessageSquare, UserRound } from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { withTwoStep } from "@/components/access/twoStep";
import { useSession } from "@/components/access/useAccess";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { SearchField } from "@/components/ui/FilterBar";
import { FormField } from "@/components/ui/form-field";
import { InfoItem } from "@/components/ui/InfoItem";
import { Input } from "@/components/ui/input";
import { ListItem, ListSkeleton } from "@/components/ui/ListItem";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { ACCOUNT_TYPE, roleTone } from "@/components/users/meta";
import { useAccessWrite, useRecordOptions } from "@/hooks/access/useAccessData";
import { passwordRuleText } from "@/lib/access/security";
import { cn } from "@/lib/utils";
import { accessService } from "@/services/accessService";
import type { AccountType, ProvisioningBatch, RecordOption } from "@/types/access";

const TYPES: AccountType[] = ["teacher", "staff", "student", "parent", "admin"];
const SUGGESTED: Record<AccountType, string[]> = { teacher: ["teacher"], staff: ["staff"], student: ["student"], parent: ["parent"], admin: ["principal"] };
/** Roles that make sense per kind of account. */
const ALLOWED: Record<AccountType, (id: string) => boolean> = {
  teacher: (id) => !["student", "parent", "school-admin"].includes(id),
  staff: (id) => !["student", "parent", "school-admin", "teacher", "class-teacher"].includes(id),
  student: (id) => id === "student",
  parent: (id) => id === "parent",
  admin: (id) => !["student", "parent", "class-teacher", "teacher"].includes(id),
};

const schema = z
  .object({
    type: z.enum(["teacher", "staff", "student", "parent", "admin"]),
    recordId: z.string().nullable(),
    name: z.string().trim().min(3, "Enter the full name."),
    username: z.string().regex(/^[a-z0-9._-]{3,40}$/, "Use 3–40 small letters, numbers, dots or dashes."),
    phone: z.string().refine((v) => !v || /^(\+?977[- ]?)?(97|98)\d{8}$/.test(v.replace(/\s/g, "")), "Enter a 10-digit mobile number starting 97 or 98."),
    email: z.union([z.literal(""), z.string().email("That email address looks wrong.")]),
    roleIds: z.array(z.string()).min(1, "Choose at least one role."),
    sendLogin: z.boolean(),
    requirePasswordChange: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.type !== "admin" && !v.recordId) ctx.addIssue({ code: "custom", path: ["recordId"], message: "Choose the school record this account belongs to." });
    if (v.sendLogin && !v.phone) ctx.addIssue({ code: "custom", path: ["phone"], message: "A phone number is needed to send the login." });
  });

type Values = z.infer<typeof schema>;

const empty = (type: AccountType, sendLogin: boolean, requirePasswordChange: boolean): Values => ({ type, recordId: null, name: "", username: "", phone: "", email: "", roleIds: SUGGESTED[type], sendLogin, requirePasswordChange });

/** Add Users › One User. */
export function OneUser({ formId, onCreated, onState }: { formId: string; onCreated: (batch: ProvisioningBatch) => void; onState: (busy: boolean) => void }) {
  const session = useSession();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: empty("teacher", session.rules.sendLoginBySms, session.rules.requirePasswordChange), mode: "onTouched" });
  const { errors, dirtyFields } = form.formState;
  const values = useWatch({ control: form.control }) as Values;
  const [search, setSearch] = useState("");
  const records = useRecordOptions(values.type, search);
  const create = useAccessWrite(accessService.createUser);
  const isAdmin = values.type === "admin";
  const roles = useMemo(() => session.roles.filter((r) => ALLOWED[values.type](r.id) || (values.type === "admin" && r.id === "school-admin" && session.user.roles.some((x) => x.roleId === "school-admin"))), [session.roles, session.user.roles, values.type]);

  // The username follows the name until someone edits it by hand.
  useEffect(() => {
    if (dirtyFields.username) return;
    let live = true;
    void accessService.suggestUsername(values.name, values.type, values.recordId).then((u) => {
      if (live) form.setValue("username", u, { shouldValidate: !!u });
    });
    return () => {
      live = false;
    };
  }, [values.name, values.type, values.recordId, dirtyFields.username, form]);

  const changeType = (type: AccountType) => {
    form.reset(empty(type, values.sendLogin, values.requirePasswordChange));
    setSearch("");
  };

  const pick = (option: RecordOption) => {
    form.setValue("recordId", option.id, { shouldValidate: true });
    form.setValue("name", option.name, { shouldValidate: true });
    form.setValue("phone", option.phone ?? "", { shouldValidate: !!option.phone });
    form.setValue("email", option.email ?? "");
    form.setValue("roleIds", option.suggestedRoleIds, { shouldValidate: true });
  };

  const submit = form.handleSubmit(
    (v) =>
      withTwoStep("users.create", () => {
        onState(true);
        create.mutate({ ...v }, { onSuccess: onCreated, onSettled: () => onState(false) });
      }),
    () => toast.error("Please fix the highlighted fields."),
  );

  const chosen = records.data?.find((r) => r.id === values.recordId);

  return (
    <form id={formId} onSubmit={(e) => void submit(e)} noValidate>
      <Stagger className="grid gap-grid xl:grid-cols-form-aside">
        <StaggerItem>
          <Card title="Account Details" icon={UserRound} iconStyle="tile">
            <div className="space-y-5">
              <div className="space-y-1.5">
                <p className="text-sm font-medium text-fg">Account type</p>
                <div className="scrollbar-none max-w-full overflow-x-auto">
                  <SegmentedControl semantics="radio" variant="pills" ariaLabel="Account type" value={values.type} onChange={changeType} options={TYPES.map((t) => ({ value: t, label: t === "admin" ? "Admin without a record" : ACCOUNT_TYPE[t].label }))} />
                </div>
              </div>

              {!isAdmin && (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-fg">
                    {ACCOUNT_TYPE[values.type].label} record <span className="text-danger">*</span>
                  </p>
                  <SearchField value={search} onChange={setSearch} label={`Search ${ACCOUNT_TYPE[values.type].label.toLowerCase()} records`} placeholder="Search by name…" />
                  <div className="max-h-56 overflow-y-auto rounded-tile border border-border/60 px-3 py-1" aria-invalid={errors.recordId ? true : undefined}>
                    {records.isPending ? (
                      <ListSkeleton rows={3} />
                    ) : (records.data ?? []).length === 0 ? (
                      <p className="py-4 text-center text-xs text-fg-muted">
                        {search.trim().length < 2 && (values.type === "student" || values.type === "parent") ? "Type a name to search, or pick from the people still waiting." : "No record matches."}
                      </p>
                    ) : (
                      <ul role="radiogroup" aria-label="School record">
                        {records.data!.map((r) => (
                          <li key={r.id}>
                            <button
                              type="button"
                              role="radio"
                              aria-checked={values.recordId === r.id}
                              disabled={r.hasAccount}
                              onClick={() => pick(r)}
                              className={cn("w-full rounded-control text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-60", values.recordId === r.id && "bg-primary-soft")}
                            >
                              <ListItem
                                leading={<PersonAvatar name={r.name} size="sm" />}
                                title={r.name}
                                subtitle={r.detail}
                                trailing={<StatusChip tone={r.hasAccount ? "neutral" : values.recordId === r.id ? "brand" : "success"}>{r.hasAccount ? "Has an account" : values.recordId === r.id ? "Chosen" : "No account"}</StatusChip>}
                              />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  {errors.recordId && <p className="text-xs text-danger" role="alert">{errors.recordId.message}</p>}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Full name" required error={errors.name?.message}>
                  <Input {...form.register("name")} readOnly={!isAdmin && !!values.recordId} />
                </FormField>
                <FormField label="Username" required error={errors.username?.message} hint="Made from the name; you can change it.">
                  <Input {...form.register("username")} autoCapitalize="none" autoComplete="off" />
                </FormField>
                <FormField label="Phone" error={errors.phone?.message}>
                  <Input {...form.register("phone")} inputMode="tel" placeholder="98XXXXXXXX" />
                </FormField>
                <FormField label="Email" error={errors.email?.message}>
                  <Input {...form.register("email")} type="email" placeholder="name@school.edu.np" />
                </FormField>
              </div>

              <Controller
                control={form.control}
                name="roleIds"
                render={({ field }) => (
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium text-fg">Roles</legend>
                    <div className="flex flex-wrap gap-2">
                      {roles.map((r) => {
                        const on = field.value.includes(r.id);
                        return (
                          <label key={r.id} className={cn("flex cursor-pointer items-center gap-2 rounded-pill border px-3 py-1.5 text-sm transition-colors duration-fast", on ? "border-primary/50 bg-primary-soft text-fg" : "border-border bg-surface text-fg-muted hover:bg-surface-muted")}>
                            <Checkbox checked={on} onCheckedChange={(v) => field.onChange(v === true ? [...field.value, r.id] : field.value.filter((x) => x !== r.id))} />
                            {r.name}
                          </label>
                        );
                      })}
                    </div>
                    <p className="text-xs text-fg-muted">Suggested from the account type. Roles add up.</p>
                    {errors.roleIds && <p className="text-xs text-danger" role="alert">{errors.roleIds.message}</p>}
                  </fieldset>
                )}
              />

              <div>
                <Controller control={form.control} name="sendLogin" render={({ field }) => <RuleToggleRow icon={MessageSquare} title="Send login details by SMS" checked={field.value} onCheckedChange={field.onChange} />} />
                <Controller control={form.control} name="requirePasswordChange" render={({ field }) => <RuleToggleRow icon={KeyRound} title="Require password change on first login" checked={field.value} onCheckedChange={field.onChange} />} />
              </div>
            </div>
          </Card>
        </StaggerItem>

        <StaggerItem>
          <Card title="Summary" icon={UserRound} iconStyle="tile">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <PersonAvatar name={values.name || "New user"} size="lg" />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-fg">{values.name || "New account"}</p>
                  <p className="truncate text-xs text-fg-muted">{isAdmin ? "Admin without a school record" : chosen?.detail ?? "No record chosen yet"}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {values.roleIds.map((id) => {
                  const role = session.roles.find((r) => r.id === id);
                  return role ? <StatusChip key={id} tone={roleTone(role)}>{role.name}</StatusChip> : null;
                })}
              </div>
              <InfoItem wrap label="Username" value={values.username || "—"} />
              <InfoItem wrap label="Password" value={`A one-time password with ${passwordRuleText(session.rules.password)}`} />
              <p className="text-xs text-fg-muted">Roles and class access are set automatically.</p>
              <Button type="submit" size="lg" shape="pill" className="w-full" loading={create.isPending}>
                Create Account
              </Button>
            </div>
          </Card>
        </StaggerItem>
      </Stagger>
    </form>
  );
}
