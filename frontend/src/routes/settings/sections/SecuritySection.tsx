import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, History, KeyRound, Laptop, LogOut, Printer, ShieldCheck, Smartphone } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";

import { useSession } from "@/components/access/useAccess";
import { PrintSheet } from "@/components/print/PrintSheet";
import { SectionHeading } from "@/components/settings/module/SectionHeading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { ErrorState } from "@/components/ui/EmptyState";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { ListItem } from "@/components/ui/ListItem";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { useFormat } from "@/hooks/useFormat";
import { usePrint } from "@/hooks/usePrint";
import { passwordRuleText } from "@/lib/access/security";
import { ruleChecks } from "@/lib/auth/password";
import { PasswordField } from "@/components/auth/PasswordField";
import { PasswordRules } from "@/components/auth/PasswordRules";
import { UsernameCard } from "@/components/auth/UsernameCard";
import { accountService, type AccountSecurity } from "@/services/accountService";
import { DEMO_PASSWORD } from "@/services/secretVault";
import type { LoginEvent } from "@/types/access";

const fail = (error: Error) => toast.error(error.message);

function useSecurity() {
  const { user } = useSession();
  return useQuery({ queryKey: ["settings", "account", user.id], queryFn: accountService.getSecurity });
}

/** Runs an account action and reloads what the page shows. */
function useAccountAction<T, R>(run: (input: T) => Promise<R>, done?: (result: R) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (result) => {
      void client.invalidateQueries({ queryKey: ["settings", "account"] });
      done?.(result);
    },
    onError: fail,
  });
}



function PasswordCard({ data }: { data: AccountSecurity }) {
  const { rules } = useSession();
  const format = useFormat();
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [others, setOthers] = useState(true);
  const [tried, setTried] = useState(false);
  const othersId = useId();
  const checks = ruleChecks(form.next, rules.password);
  const mismatch = form.confirm !== "" && form.confirm !== form.next;
  const ready = form.current !== "" && checks.every((c) => c.met) && form.confirm === form.next;
  const change = useAccountAction(accountService.changePassword, (r) => {
    setForm({ current: "", next: "", confirm: "" });
    setTried(false);
    toast.success("Password changed.", { description: r.signedOut ? `${r.signedOut} other ${r.signedOut === 1 ? "device was" : "devices were"} signed out.` : undefined });
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (ready) change.mutate({ current: form.current, next: form.next, signOutOthers: others });
  };
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div data-setting="security.password" className="setting-row relative">
      <Card title="Change password" icon={KeyRound} subtitle={`Last changed ${format.date(data.passwordChangedAt)}`}>
        <form onSubmit={submit} noValidate className="grid gap-grid lg:grid-cols-2">
          <div className="space-y-4">
            <input type="text" autoComplete="username" value={data.username} readOnly hidden />
            <FormField label="Current password" required hint={data.demoPassword ? `Demo password: ${DEMO_PASSWORD} (until you change it).` : undefined} error={tried && !form.current ? "Enter your current password." : undefined}>
              <PasswordField label="Current password" autoComplete="current-password" value={form.current} onChange={set("current")} />
            </FormField>
            <FormField label="New password" required error={tried && !checks.every((c) => c.met) ? `Use ${passwordRuleText(rules.password)}.` : undefined}>
              <PasswordField label="New password" autoComplete="new-password" value={form.next} onChange={set("next")} />
            </FormField>
            <FormField label="Confirm new password" required error={mismatch ? "The two new passwords don't match." : undefined}>
              <PasswordField label="Confirm new password" autoComplete="new-password" value={form.confirm} onChange={set("confirm")} />
            </FormField>
            <label htmlFor={othersId} className="flex items-center gap-2.5 text-sm text-fg">
              <Checkbox id={othersId} checked={others} onCheckedChange={(c) => setOthers(c === true)} />
              Sign out of other devices
            </label>
            <Button type="submit" shape="pill" loading={change.isPending}>
              Change password
            </Button>
          </div>
          <PasswordRules password={form.next} rule={rules.password} />
        </form>
      </Card>
    </div>
  );
}

function RecoveryCodes({ codes, onClose }: { codes: string[]; onClose: () => void }) {
  const { printing, print } = usePrint();
  const { user } = useSession();
  const text = [`Recovery codes for ${user.name}`, "Each code works once. Keep them somewhere safe.", "", ...codes].join("\n");
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "recovery-codes.txt";
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="space-y-3 rounded-tile border border-warning/40 bg-warning-soft p-4" role="region" aria-label="Recovery codes">
      <p className="text-sm font-medium text-fg">Save these now — they are shown only once. Each works one time.</p>
      <ul className="grid grid-cols-2 gap-2 font-mono text-sm text-fg" data-keep-digits>
        {codes.map((c) => (
          <li key={c} className="rounded-control bg-surface px-3 py-1.5 text-center">
            {c}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" shape="pill" onClick={download}>
          <Download aria-hidden />
          Download .txt
        </Button>
        <Button size="sm" shape="pill" variant="outline" onClick={print}>
          <Printer aria-hidden />
          Print
        </Button>
        <Button size="sm" shape="pill" variant="ghost" onClick={onClose}>
          I've saved them
        </Button>
      </div>
      {printing && (
        <PrintSheet title="Recovery codes">
          <pre data-keep-digits className="text-base leading-8 text-fg">
            {text}
          </pre>
        </PrintSheet>
      )}
    </div>
  );
}

function TwoStepCard({ data }: { data: AccountSecurity }) {
  const format = useFormat();
  const [method, setMethod] = useState<"app" | "sms">("app");
  const [setting, setSetting] = useState(false);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [turningOff, setTurningOff] = useState(false);
  const generate = useAccountAction<void, string[]>(() => accountService.generateRecoveryCodes(), setCodes);
  const enable = useAccountAction(
    () => accountService.enableTwoStep(method, code),
    () => {
      setSetting(false);
      setCode("");
      toast.success("Two-step sign-in is on.");
      generate.mutate();
    },
  );
  const disable = useAccountAction<void, void>(
    () => accountService.disableTwoStep(),
    () => {
      setTurningOff(false);
      setCodes(null);
      toast.success("Two-step sign-in is off.");
    },
  );
  const on = !!data.twoStep;

  return (
    <div data-setting="security.twoStep" className="setting-row relative">
      <Card
        title="Two-step sign-in"
        icon={ShieldCheck}
        wrapHeader
        actions={
          <div className="flex flex-wrap gap-2">
            {data.twoStepRequired && <StatusChip tone="warning">Required for your role</StatusChip>}
            <StatusChip tone={on ? "success" : "neutral"}>{on ? "On" : "Off"}</StatusChip>
          </div>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-fg-muted">
            {on ? `On since ${format.date(data.twoStep!.enabledAt)}, with ${data.twoStep!.method === "app" ? "an authenticator app" : "SMS codes"}.` : "Add a second code to your password, so a stolen password isn't enough to sign in."}
          </p>
          {!setting && (
            <div className="flex flex-wrap gap-2">
              {!on && (
                <Button shape="pill" onClick={() => setSetting(true)}>
                  Set up
                </Button>
              )}
              {on && (
                <>
                  <Button variant="outline-primary" shape="pill" loading={generate.isPending} onClick={() => generate.mutate()}>
                    {data.recoveryCodesLeft ? "Make new recovery codes" : "Get recovery codes"}
                  </Button>
                  <Button variant="outline" shape="pill" onClick={() => setSetting(true)}>
                    Change method
                  </Button>
                  <Button variant="ghost" shape="pill" disabled={data.twoStepRequired} title={data.twoStepRequired ? "Your role must keep it on." : undefined} onClick={() => setTurningOff(true)}>
                    Turn off
                  </Button>
                </>
              )}
            </div>
          )}
          {setting && (
            <form
              className="space-y-4 rounded-tile bg-surface-muted p-4"
              onSubmit={(e) => {
                e.preventDefault();
                enable.mutate(undefined);
              }}
            >
              <SegmentedControl
                semantics="radio"
                ariaLabel="How to receive codes"
                value={method}
                onChange={setMethod}
                options={[
                  { value: "app", label: "Authenticator app", icon: ShieldCheck },
                  { value: "sms", label: "SMS", icon: Smartphone },
                ]}
              />
              {method === "app" ? (
                <div className="flex flex-wrap items-center gap-4">
                  <span className="rounded-tile border border-border bg-surface p-3 text-fg">
                    <QRCodeSVG value={`otpauth://totp/School:${encodeURIComponent(data.username)}?secret=DEMOSECRETONLY&issuer=School`} size={128} fgColor="currentColor" bgColor="transparent" title="Placeholder QR code for the authenticator app" />
                  </span>
                  <p className="max-w-xs text-sm text-fg-muted">Scan this with your authenticator app, then enter the 6-digit code it shows. (Demo: any 6 digits work.)</p>
                </div>
              ) : (
                <p className="text-sm text-fg-muted">We'll text a 6-digit code to the phone number on your profile. (Demo: any 6 digits work.)</p>
              )}
              <FormField label="6-digit code" className="max-w-xs">
                <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="text-center tracking-[0.4em] tabular" />
              </FormField>
              <div className="flex gap-2">
                <Button type="submit" shape="pill" disabled={code.length !== 6} loading={enable.isPending}>
                  Turn on
                </Button>
                <Button type="button" variant="ghost" shape="pill" onClick={() => setSetting(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          )}
          {on && !codes && data.recoveryCodesLeft > 0 && <p className="text-xs text-fg-muted">{data.recoveryCodesLeft} recovery codes are ready for when you don't have your phone.</p>}
          {codes && <RecoveryCodes codes={codes} onClose={() => setCodes(null)} />}
        </div>
      </Card>
      <ConfirmDialog open={turningOff} onOpenChange={setTurningOff} variant="danger" title="Turn off two-step sign-in?" description="Only your password will protect this account." confirmLabel="Turn off" loading={disable.isPending} onConfirm={() => disable.mutate(undefined)} />
    </div>
  );
}

function SessionsCard({ data }: { data: AccountSecurity }) {
  const format = useFormat();
  const one = useAccountAction(accountService.signOutSession, () => toast.success("Signed out of that device."));
  const all = useAccountAction<void, number>(
    () => accountService.signOutOthers(),
    (n) => toast.success(n ? `Signed out of ${n} other ${n === 1 ? "device" : "devices"}.` : "No other devices were signed in."),
  );
  const others = data.sessions.filter((s) => !s.current).length;
  return (
    <div data-setting="security.sessions" className="setting-row relative">
      <Card
        title="My devices and sessions"
        icon={Laptop}
        wrapHeader
        actions={
          <Button variant="outline" size="sm" shape="pill" disabled={!others} loading={all.isPending} onClick={() => all.mutate(undefined)}>
            <LogOut aria-hidden />
            Sign out all others
          </Button>
        }
      >
        <ul>
          {data.sessions.map((s) => (
            <li key={s.id}>
              <ListItem
                divided
                leading={/phone/i.test(s.device) ? <Smartphone aria-hidden className="h-5 w-5 text-primary" /> : <Laptop aria-hidden className="h-5 w-5 text-primary" />}
                title={`${s.device} · ${s.browser}`}
                subtitle={`${s.location} · ${s.ip} · ${s.current ? "active now" : `last active ${format.dateTime(s.lastActive)}`}`}
                trailing={
                  s.current ? (
                    <StatusChip tone="success">This device</StatusChip>
                  ) : (
                    <Button variant="ghost" size="xs" shape="pill" loading={one.isPending && one.variables === s.id} onClick={() => one.mutate(s.id)} aria-label={`Sign out ${s.device}, ${s.location}`}>
                      Sign out
                    </Button>
                  )
                }
              />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function SignInsCard({ rows }: { rows: LoginEvent[] }) {
  const format = useFormat();
  const columns: DataTableColumn<LoginEvent>[] = [
    { key: "at", header: "Time", render: (r): ReactNode => <span className="whitespace-nowrap tabular">{format.dateTime(r.at)}</span>, card: "title" },
    { key: "result", header: "Result", render: (r) => <StatusChip tone={r.success ? "success" : "danger"}>{r.success ? "Signed in" : (r.reason ?? "Failed")}</StatusChip> },
    { key: "device", header: "Device", render: (r) => r.device },
    { key: "place", header: "Place", render: (r) => r.location },
  ];
  return (
    <div data-setting="security.signins" className="setting-row relative">
      <Card title="Recent sign-ins" icon={History} subtitle="Last 20">
        <DataTable empty={{ title: "No sign-ins yet", description: "Your sign-ins appear here." }} caption="Your recent sign-ins" columns={columns} rows={rows} rowKey={(r) => r.id} density="compact" cardsOnPhone pageSize={8} />
      </Card>
    </div>
  );
}

/** My Account › Password & Security. The rules themselves belong to Users & Access. */
export function SecuritySection() {
  const query = useSecurity();
  return (
    <>
      <SectionHeading section="security" />
      {query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} retrying={query.isRefetching} />
      ) : !query.data ? (
        <PageSkeleton variant="form" />
      ) : (
        <>
          <UsernameCard username={query.data.username} note="Ask your school office to change your username." />
          <PasswordCard data={query.data} />
          <TwoStepCard data={query.data} />
          <SessionsCard data={query.data} />
          <SignInsCard rows={query.data.signIns} />
        </>
      )}
    </>
  );
}
