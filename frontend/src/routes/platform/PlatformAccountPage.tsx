/** Platform › Password & Security: a platform person's own username and password. */
import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";

import { PasswordField } from "@/components/auth/PasswordField";
import { PasswordRules } from "@/components/auth/PasswordRules";
import { UsernameCard } from "@/components/auth/UsernameCard";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { ruleChecks } from "@/lib/auth/password";
import { authService } from "@/services/authService";
import { platformState } from "@/services/platform/platformStore";

const EMPTY = { current: "", next: "", confirm: "" };

export function PlatformAccountPage() {
  const [username] = useState(() => authService.myAccount()?.username ?? "");
  const rule = platformState().settings.templates.securityRules.password;
  const [form, setForm] = useState(EMPTY);
  const [tried, setTried] = useState(false);
  const met = ruleChecks(form.next, rule).every((c) => c.met);
  const mismatch = form.confirm !== "" && form.confirm !== form.next;
  const change = useMutation({
    mutationFn: () => authService.changePassword(form.current, form.next),
    onSuccess: () => {
      setForm(EMPTY);
      setTried(false);
      toast.success("Password changed.");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (form.current && met && form.confirm === form.next) change.mutate();
  };
  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="space-y-grid">
      <PageHeader title="Password & Security" description="How you sign in to the platform console." />
      <UsernameCard username={username} note="Another platform administrator can change your username." />
      <Card title="Change password" icon={KeyRound}>
        <form onSubmit={submit} noValidate className="mb-card-body grid gap-grid lg:grid-cols-2">
          <div className="space-y-4">
            <input type="text" autoComplete="username" value={username} readOnly hidden />
            <FormField label="Current password" required error={tried && !form.current ? "Enter your current password." : undefined}>
              <PasswordField label="Current password" autoComplete="current-password" value={form.current} onChange={set("current")} />
            </FormField>
            <FormField label="New password" required error={tried && !met ? "The password doesn't meet every rule yet." : undefined}>
              <PasswordField label="New password" autoComplete="new-password" value={form.next} onChange={set("next")} />
            </FormField>
            <FormField label="Confirm new password" required error={mismatch ? "The two new passwords don't match." : undefined}>
              <PasswordField label="Confirm new password" autoComplete="new-password" value={form.confirm} onChange={set("confirm")} />
            </FormField>
            <Button type="submit" shape="pill" loading={change.isPending}>
              Change password
            </Button>
          </div>
          <PasswordRules password={form.next} rule={rule} title="Password rules" />
        </form>
      </Card>
    </div>
  );
}
