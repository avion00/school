import { useEffect, useState, useSyncExternalStore } from "react";
import { ShieldCheck } from "lucide-react";

import { cancelVerification, completeVerification, getPendingVerification, subscribeVerification } from "@/components/access/twoStep";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { permissionLabel, type Permission } from "@/lib/access/permissions";

/** The mock 2-step dialog: any 6 digits are accepted (the server will check the real code). */
export function TwoStepHost() {
  const pending = useSyncExternalStore(subscribeVerification, getPendingVerification, getPendingVerification);
  const [code, setCode] = useState("");
  const [asked, setAsked] = useState<Permission | null>(null);
  useEffect(() => {
    setCode("");
    if (pending) setAsked(pending.permission);
  }, [pending]);
  const ready = /^\d{6}$/.test(code);

  return (
    <ConfirmDialog
      open={!!pending}
      onOpenChange={(open) => !open && cancelVerification()}
      icon={ShieldCheck}
      title="Confirm it's you"
      description={asked ? `“${permissionLabel(asked)}” is a sensitive action. Enter the 6-digit code from your authenticator app. We ask once per session.` : undefined}
      confirmLabel="Verify and continue"
      confirmDisabled={!ready}
      onConfirm={completeVerification}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) completeVerification();
        }}
      >
        <FormField label="Verification code" hint="Demo: any 6 digits work.">
          <Input
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            className="text-center text-lg tracking-[0.5em] tabular"
          />
        </FormField>
      </form>
    </ConfirmDialog>
  );
}
