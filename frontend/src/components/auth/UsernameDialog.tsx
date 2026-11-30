import { useEffect, useState } from "react";
import { AtSign } from "lucide-react";

import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { authService } from "@/services/authService";

/** Change someone's username, checking as you type that nobody on the platform has it. */
export function UsernameDialog({
  account,
  loading,
  onClose,
  onSave,
}: {
  /** Null keeps the dialog closed. */
  account: { id: string; name: string; username: string } | null;
  loading: boolean;
  onClose: () => void;
  onSave: (username: string) => void;
}) {
  const [value, setValue] = useState("");
  const [checked, setChecked] = useState<{ value: string; problem: string | null } | null>(null);
  const wanted = value.trim().toLowerCase();
  const accountId = account?.id;
  useEffect(() => setValue(account?.username ?? ""), [account?.id, account?.username]);
  // A moment after the typing stops.
  useEffect(() => {
    if (!accountId || !wanted) return;
    const timer = setTimeout(() => setChecked({ value: wanted, problem: authService.usernameProblem(wanted, accountId) }), 250);
    return () => clearTimeout(timer);
  }, [accountId, wanted]);

  const fresh = checked?.value === wanted;
  const same = wanted === account?.username;
  const available = fresh && !checked.problem && !same;

  return (
    <ConfirmDialog
      open={!!account}
      onOpenChange={(open) => !open && onClose()}
      icon={AtSign}
      title={`Change ${account?.name ?? ""}'s username`}
      description="The old username stops working at once. They are told the new one."
      confirmLabel="Change username"
      confirmDisabled={!available}
      loading={loading}
      onConfirm={() => available && onSave(wanted)}
    >
      <FormField
        label="New username"
        hint={same ? "4–32 characters: small letters, numbers and dots." : !fresh ? "Checking…" : checked.problem ? undefined : "Available."}
        error={fresh && !same && checked.problem ? checked.problem : undefined}
      >
        <Input autoCapitalize="none" autoComplete="off" spellCheck={false} maxLength={32} value={value} onChange={(e) => setValue(e.target.value)} />
      </FormField>
    </ConfirmDialog>
  );
}
