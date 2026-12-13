import { useEffect, useState } from "react";
import { Clock, KeyRound, Lock, SlidersHorizontal, UserCog, LogIn } from "lucide-react";
import { toast } from "sonner";

import { withTwoStep } from "@/components/access/twoStep";
import { useCan, useSession } from "@/components/access/useAccess";
import { SettingsLayout, type SettingsSection } from "@/components/layout/SettingsLayout";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { ListSkeleton } from "@/components/ui/ListItem";
import { TimeSelect } from "@/components/ui/TimeSelect";
import { UnsavedChangesBar } from "@/components/ui/UnsavedChangesBar";
import { useAccessWrite, useSecurityRules } from "@/hooks/access/useAccessData";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { passwordRuleText } from "@/lib/access/security";
import { formatTime } from "@/lib/attendance";
import { accessService, rulesProblem } from "@/services/accessService";
import { EnforcedBadge } from "@/components/settings/module/SourceBadge";
import type { RuleLock } from "@/lib/settings/platform/enforce";
import type { SecurityRules } from "@/types/access";
import { useDraftSnapshot } from "@/hooks/useDraftSnapshot";

export type RulesSectionId = "sign-in" | "passwords" | "sessions" | "accounts";

const SECTIONS: SettingsSection<RulesSectionId>[] = [
  { id: "sign-in", label: "Sign-in", icon: LogIn },
  { id: "passwords", label: "Passwords", icon: KeyRound },
  { id: "sessions", label: "Sessions", icon: Clock },
  { id: "accounts", label: "Accounts", icon: UserCog },
];

function Value({ label, lock, children }: { label: string; lock?: RuleLock; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-3 last:border-b-0">
      <span className="flex min-w-[8rem] flex-1 flex-wrap items-center gap-2 text-sm font-medium text-fg">
        {label}
        {lock && <EnforcedBadge note={lock.note} />}
      </span>
      {children}
    </div>
  );
}

/** A switch title with the platform's lock beside it. */
const titled = (title: string, lock?: RuleLock) => (
  <span className="flex flex-wrap items-center gap-2">
    {title}
    {lock && <EnforcedBadge note={lock.note} />}
  </span>
);

/** What changed, in words, for the confirm dialog. */
function summarise(before: SecurityRules, after: SecurityRules): string[] {
  const out: string[] = [];
  const onOff = (v: boolean) => (v ? "on" : "off");
  if (before.twoStepForSensitive !== after.twoStepForSensitive) out.push(`2-step for sensitive actions: ${onOff(after.twoStepForSensitive)}`);
  if (before.twoStepRoles.join() !== after.twoStepRoles.join()) out.push(`2-step is required for ${after.twoStepRoles.length ? after.twoStepRoles.length : "no"} roles`);
  if (before.lockoutAttempts !== after.lockoutAttempts || before.lockoutMinutes !== after.lockoutMinutes) out.push(`Lock after ${after.lockoutAttempts} wrong passwords for ${after.lockoutMinutes} minutes`);
  if (passwordRuleText(before.password) !== passwordRuleText(after.password)) out.push(`Passwords need ${passwordRuleText(after.password)}`);
  if (before.sessionTimeoutMinutes !== after.sessionTimeoutMinutes) out.push(`Sign out after ${after.sessionTimeoutMinutes} minutes without activity`);
  if (JSON.stringify(before.staffHours) !== JSON.stringify(after.staffHours)) out.push(after.staffHours.enabled ? `Staff sign in between ${formatTime(after.staffHours.from)} and ${formatTime(after.staffHours.to)}` : "Staff can sign in at any time");
  if (before.inactiveDays !== after.inactiveDays) out.push(`Accounts are inactive after ${after.inactiveDays} days`);
  if (before.activationReminderDays !== after.activationReminderDays) out.push(`Activation reminder after ${after.activationReminderDays} days`);
  if (before.expiryReminderDays !== after.expiryReminderDays) out.push(`Temporary role reminder ${after.expiryReminderDays} days before the end`);
  if (before.parentReadOnlyDays !== after.parentReadOnlyDays) out.push(`Parents keep read-only access for ${after.parentReadOnlyDays} days`);
  if (before.sendLoginBySms !== after.sendLoginBySms) out.push(`Send login details by SMS: ${onOff(after.sendLoginBySms)}`);
  if (before.requirePasswordChange !== after.requirePasswordChange) out.push(`Ask to change password on first login: ${onOff(after.requirePasswordChange)}`);
  if (before.studentUsernameStyle !== after.studentUsernameStyle) out.push(`New student usernames use the ${after.studentUsernameStyle === "admission" ? "admission number" : "student's name"}`);
  return out;
}

export function SecurityRulesCard({ section, onSection, highlight }: { section: RulesSectionId; onSection: (s: RulesSectionId) => void; highlight?: boolean }) {
  const query = useSecurityRules();
  const canEdit = useCan("users.edit");
  const session = useSession();
  const roles = session.roles;
  // Rules the platform holds (Platform Settings → Security Rules): a school can be stricter, not weaker.
  const locks = session.ruleLocks ?? {};
  const held = (path: string) => locks[path];
  const heldOn = (path: string) => held(path)?.kind === "on";
  const save = useAccessWrite(accessService.saveRules);
  const [draft, setDraft] = useState<SecurityRules | null>(null);
  const [confirm, setConfirm] = useState(false);
  // The session follows platform changes at once; the query only on refetch.
  const saved = query.data ? session.rules : undefined;
  const savedKey = JSON.stringify(saved ?? null);
  useEffect(() => setDraft(null), [savedKey]);
  const form = draft ?? saved;
  const dirty = Boolean(draft && saved && JSON.stringify(draft) !== savedKey);
  useDraftSnapshot("security-rules", dirty ? draft : null, setDraft, !!saved);
  const { blocker } = useUnsavedChangesGuard(dirty);
  const set = (patch: Partial<SecurityRules>) => form && setDraft({ ...form, ...patch });
  const problem = form ? rulesProblem(form) : null;
  const changes = form && saved ? summarise(saved, form) : [];

  const askSave = () => {
    if (problem) toast.error(problem);
    else setConfirm(true);
  };

  const stepper = (label: string, key: "lockoutAttempts" | "lockoutMinutes" | "sessionTimeoutMinutes" | "inactiveDays" | "activationReminderDays" | "expiryReminderDays" | "parentReadOnlyDays", min: number, max: number, step: number, suffix: string) => {
    const lock = held(key);
    const lo = lock?.kind === "min" ? Math.max(min, lock.value as number) : min;
    const hi = lock?.kind === "max" ? Math.min(max, lock.value as number) : max;
    return (
    <Value label={label} lock={lock}>
      {canEdit ? (
        <NumberStepper label={label} value={form![key]} onChange={(v) => set({ [key]: v })} min={lo} max={hi} step={step} suffix={suffix} />
      ) : (
        <span className="text-sm tabular text-fg">{form![key]} {suffix}</span>
      )}
    </Value>
    );
  };

  return (
    <Card title="Security Rules" icon={SlidersHorizontal} subtitle="Apply to everyone from their next sign-in." className={highlight ? "h-full ring-2 ring-primary/40" : "h-full"}>
      <AsyncContent query={query} skeleton={<ListSkeleton rows={4} />}>
        {() =>
          form && (
            <div className="space-y-4">
              <SettingsLayout horizontal sections={SECTIONS} active={section} onChange={onSection} label="Security rule groups">
                {section === "sign-in" && (
                  <div>
                    <RuleToggleRow icon={Lock} title="Ask for a 2-step code before sensitive actions" description="Voiding receipts, publishing results, changing accounts and settings." checked={form.twoStepForSensitive} disabled={!canEdit} onCheckedChange={(twoStepForSensitive) => set({ twoStepForSensitive })} />
                    <fieldset className="border-b border-border py-3">
                      <legend className="text-sm font-medium text-fg">2-step required for</legend>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
                        {["school-admin", "principal", "accountant", "exam-coordinator", "teacher", "cashier"].map((id) => {
                          const role = roles.find((r) => r.id === id);
                          if (!role) return null;
                          const required = heldOn(`twoStepRoles:${id}`);
                          return (
                            <label key={id} className="flex items-center gap-2 text-sm text-fg" title={required ? "Required by the platform" : undefined}>
                              <Checkbox disabled={!canEdit || required} checked={form.twoStepRoles.includes(id)} onCheckedChange={(v) => set({ twoStepRoles: v === true ? [...form.twoStepRoles, id] : form.twoStepRoles.filter((x) => x !== id) })} />
                              {role.plural}
                              {required && <Lock aria-label="Required by the platform" className="h-3 w-3 text-warning" />}
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                    {stepper("Lock after wrong passwords", "lockoutAttempts", 3, 10, 1, "tries")}
                    {stepper("Lock for", "lockoutMinutes", 5, 1440, 5, "min")}
                  </div>
                )}
                {section === "passwords" && (
                  <div>
                    <Value label="Shortest password" lock={held("password.minLength")}>
                      {canEdit ? (
                        <NumberStepper label="Shortest password" value={form.password.minLength} min={Math.max(6, (held("password.minLength")?.value as number | undefined) ?? 6)} max={32} suffix="characters" onChange={(minLength) => set({ password: { ...form.password, minLength } })} />
                      ) : (
                        <span className="text-sm text-fg">{form.password.minLength} characters</span>
                      )}
                    </Value>
                    {(
                      [
                        ["requireUppercase", "Needs a capital letter"],
                        ["requireNumber", "Needs a number"],
                        ["requireSymbol", "Needs a symbol"],
                      ] as const
                    ).map(([key, label]) => (
                      <RuleToggleRow key={key} title={titled(label, heldOn(`password.${key}`) ? held(`password.${key}`) : undefined)} checked={form.password[key]} disabled={!canEdit || heldOn(`password.${key}`)} onCheckedChange={(v) => set({ password: { ...form.password, [key]: v } })} />
                    ))}
                    <p className="pt-2 text-xs text-fg-muted" aria-live="polite">Rule: {passwordRuleText(form.password)}.</p>
                  </div>
                )}
                {section === "sessions" && (
                  <div>
                    {stepper("Sign out after inactivity", "sessionTimeoutMinutes", 5, 480, 5, "min")}
                    <RuleToggleRow title="Limit staff sign-in hours" description="Sign-ins outside these hours raise an alert." checked={form.staffHours.enabled} disabled={!canEdit} onCheckedChange={(enabled) => set({ staffHours: { ...form.staffHours, enabled } })} />
                    {form.staffHours.enabled && (
                      <Value label="Allowed hours">
                        {canEdit ? (
                          <span className="flex flex-wrap items-center gap-2">
                            <TimeSelect aria-label="Allowed from" className="w-32" value={form.staffHours.from} from="04:00" to="12:00" step={30} onChange={(from) => set({ staffHours: { ...form.staffHours, from } })} />
                            <span className="text-fg-muted">to</span>
                            <TimeSelect aria-label="Allowed until" className="w-32" value={form.staffHours.to} from="12:00" to="23:30" step={30} onChange={(to) => set({ staffHours: { ...form.staffHours, to } })} />
                          </span>
                        ) : (
                          <span className="text-sm text-fg">{formatTime(form.staffHours.from)} – {formatTime(form.staffHours.to)}</span>
                        )}
                      </Value>
                    )}
                  </div>
                )}
                {section === "accounts" && (
                  <div>
                    {stepper("Inactive after", "inactiveDays", 14, 365, 1, "days")}
                    {stepper("Activation reminder after", "activationReminderDays", 1, 60, 1, "days")}
                    {stepper("Temporary role reminder", "expiryReminderDays", 1, 30, 1, "days before")}
                    {stepper("Parent read-only access", "parentReadOnlyDays", 0, 365, 5, "days")}
                    <RuleToggleRow title="Send login details by SMS" description="Username and sign-in link, when an account is created or reset. Never the password." checked={form.sendLoginBySms} disabled={!canEdit} onCheckedChange={(sendLoginBySms) => set({ sendLoginBySms })} />
                    <RuleToggleRow title={titled("Ask to change password on first login", heldOn("requirePasswordChange") ? held("requirePasswordChange") : undefined)} description="Temporary passwords are replaced by the person's own." checked={form.requirePasswordChange} disabled={!canEdit || heldOn("requirePasswordChange")} onCheckedChange={(requirePasswordChange) => set({ requirePasswordChange })} />
                    <Value label="Student username style">
                      {canEdit ? (
                        <PremiumSelect
                          aria-label="Student username style"
                          className="w-52"
                          value={form.studentUsernameStyle}
                          onChange={(v) => set({ studentUsernameStyle: v as SecurityRules["studentUsernameStyle"] })}
                          options={[{ value: "name", label: "Name-based" }, { value: "admission", label: "Admission-number-based" }]}
                        />
                      ) : (
                        <span className="text-sm text-fg">{form.studentUsernameStyle === "admission" ? "Admission-number-based" : "Name-based"}</span>
                      )}
                    </Value>
                  </div>
                )}
              </SettingsLayout>
              {problem && <p className="text-xs text-danger" role="alert">{problem}</p>}
              {canEdit && (
                <Button shape="pill" className="w-full" disabled={!dirty} loading={save.isPending} onClick={askSave}>
                  Save Rules
                </Button>
              )}
            </div>
          )
        }
      </AsyncContent>

      <UnsavedChangesBar className="mt-4" visible={dirty} onDiscard={() => setDraft(null)} onSave={askSave} saving={save.isPending} saveLabel="Save Rules" />
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        icon={Lock}
        title="Save the security rules?"
        description="They apply to the whole school."
        confirmLabel="Save Rules"
        loading={save.isPending}
        onConfirm={() =>
          form &&
          withTwoStep("users.edit", () =>
            save.mutate(form, {
              onSuccess: () => {
                setConfirm(false);
                setDraft(null);
                toast.success("Security rules saved.", { description: "The change is in the activity log." });
              },
              onError: () => setConfirm(false),
            }),
          )
        }
      >
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-fg">
          {changes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </ConfirmDialog>
      <ConfirmDialog open={blocker.state === "blocked"} onOpenChange={(o) => !o && blocker.reset?.()} title="Leave without saving?" description="Your rule changes will be lost." confirmLabel="Leave" variant="danger" onConfirm={() => blocker.proceed?.()} />
    </Card>
  );
}
