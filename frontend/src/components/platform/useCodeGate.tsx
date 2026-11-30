/**
 * The platform console's 2-step dialog: changing someone's sign-in asks for a
 * code every time. Mock: any 6 digits (the server will check the real code).
 */
import { useState } from "react";
import { ShieldCheck } from "lucide-react";

import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";

export function useCodeGate() {
  const [pending, setPending] = useState<{ title: string; run: () => void } | null>(null);
  const [code, setCode] = useState("");
  const ready = /^\d{6}$/.test(code);

  const confirm = () => {
    if (!pending || !ready) return;
    setPending(null);
    pending.run();
  };

  const dialog = (
    <ConfirmDialog
      open={!!pending}
      onOpenChange={(open) => !open && setPending(null)}
      icon={ShieldCheck}
      title="Confirm it's you"
      description={pending ? `${pending.title}. This is a sensitive action, written to both audit logs. Enter your 6-digit code.` : undefined}
      confirmLabel="Verify and continue"
      confirmDisabled={!ready}
      onConfirm={confirm}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          confirm();
        }}
      >
        <FormField label="Verification code" hint="Demo: any 6 digits work.">
          <Input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="text-center text-lg tracking-[0.5em] tabular" />
        </FormField>
      </form>
    </ConfirmDialog>
  );

  return {
    dialog,
    ask: (title: string, run: () => void) => {
      setCode("");
      setPending({ title, run });
    },
  };
}
