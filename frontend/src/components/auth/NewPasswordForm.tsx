import { useState, type FormEvent, type ReactNode } from "react";

import { AuthError, StepHeading } from "@/components/auth/AuthShell";
import { PasswordField } from "@/components/auth/PasswordField";
import { PasswordRules } from "@/components/auth/PasswordRules";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import type { PasswordRule } from "@/lib/access/security";
import { ruleChecks } from "@/lib/auth/password";

/** Choose a new password: the rules tick off as you type, then confirm it. */
export function NewPasswordForm({
  title,
  description,
  rule,
  username,
  busy,
  error,
  submitLabel,
  onSubmit,
}: {
  title: string;
  description: ReactNode;
  rule: PasswordRule;
  /** For password managers. */
  username?: string;
  busy: boolean;
  error: string | null;
  submitLabel: string;
  onSubmit: (password: string) => void;
}) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [tried, setTried] = useState(false);
  const met = ruleChecks(password, rule).every((c) => c.met);
  const mismatch = (tried || confirm.length >= password.length) && confirm !== "" && confirm !== password;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (met && confirm === password) onSubmit(password);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <StepHeading title={title}>{description}</StepHeading>
      <input type="text" autoComplete="username" value={username ?? ""} readOnly hidden />
      <FormField label="New password" error={tried && !met ? "The password doesn't meet every rule yet." : undefined}>
        <PasswordField label="New password" autoComplete="new-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
      </FormField>
      <FormField label="Confirm new password" error={mismatch ? "The two passwords don't match." : tried && !confirm ? "Type the password again." : undefined}>
        <PasswordField label="Confirm new password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </FormField>
      <PasswordRules password={password} rule={rule} title="Password rules" />
      <AuthError>{error}</AuthError>
      <Button type="submit" shape="pill" size="lg" className="w-full" loading={busy}>
        {submitLabel}
      </Button>
    </form>
  );
}
