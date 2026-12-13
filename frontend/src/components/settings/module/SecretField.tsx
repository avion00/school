import { useState } from "react";
import { Eye, EyeOff, KeyRound, Pencil, X } from "lucide-react";

import { withTwoStep } from "@/components/access/twoStep";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import type { Permission } from "@/lib/access/permissions";

/**
 * A key or password. It stays masked; seeing or replacing it asks for the
 * 2-step code. The new value is only held here until it is saved.
 */
export function SecretField({
  label,
  isSet,
  masked,
  value,
  onChange,
  onReveal,
  permission,
  gate,
  id,
  "aria-describedby": describedBy,
}: {
  label: string;
  /** A value is already saved. */
  isSet: boolean;
  masked: string;
  /** The replacement being typed ("" = keep the saved one). */
  value: string;
  onChange: (value: string) => void;
  onReveal: () => Promise<string>;
  /** School settings: the permission whose 2-step check guards the key. */
  permission?: Permission;
  /** Another 2-step check (the platform console's). */
  gate?: (title: string, run: () => void) => void;
  id?: string;
  "aria-describedby"?: string;
}) {
  const [revealed, setRevealed] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const typing = editing || !isSet;
  const check = (title: string, run: () => void) => (gate ? gate(title, run) : withTwoStep(permission!, run));

  const reveal = () =>
    check(`Show the ${label}`, () => {
      setBusy(true);
      void onReveal()
        .then(setRevealed)
        .finally(() => setBusy(false));
    });

  return (
    <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <KeyRound aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" />
        {typing ? (
          <Input id={id} aria-label={label} aria-describedby={describedBy} type="password" autoComplete="new-password" spellCheck={false} value={value} onChange={(e) => onChange(e.target.value)} placeholder={isSet ? "Type the new key" : "Not set — type the key"} className="pl-9" autoFocus={editing} />
        ) : (
          <Input id={id} aria-label={label} aria-describedby={describedBy} readOnly value={revealed ?? masked} className="pl-9 font-mono" data-secret={revealed ? "shown" : "hidden"} />
        )}
      </div>
      {isSet && !editing && (
        <>
          <IconButton icon={revealed ? EyeOff : Eye} label={revealed ? `Hide ${label}` : `Show ${label}`} size="sm" variant="outline" disabled={busy} aria-pressed={!!revealed} onClick={() => (revealed ? setRevealed(null) : reveal())} />
          <IconButton
            icon={Pencil}
            label={`Replace ${label}`}
            size="sm"
            variant="outline"
            onClick={() =>
              check(`Replace the ${label}`, () => {
                setRevealed(null);
                setEditing(true);
              })
            }
          />
        </>
      )}
      {editing && (
        <IconButton
          icon={X}
          label={`Keep the saved ${label}`}
          size="sm"
          variant="outline"
          onClick={() => {
            onChange("");
            setEditing(false);
          }}
        />
      )}
    </div>
  );
}
