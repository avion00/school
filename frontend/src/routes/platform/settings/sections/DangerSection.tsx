import { useState, type ReactNode } from "react";
import { KeyRound, Languages, LogOut, PauseCircle, PlayCircle, Trash2, type LucideIcon } from "lucide-react";
import { toast } from "sonner";

import { useOps } from "@/components/platform/settings/opsHooks";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { useCanEditPlatformSection, usePlatformField } from "@/components/platform/settings/usePlatformSettings";
import { useCodeGate } from "@/components/platform/useCodeGate";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { formatDateTime } from "@/lib/format";
import { forceSignOutAll, purgeCandidates, purgeDeletedSchools, resetAllTranslations, rotateSecrets, setPaused } from "@/services/platform/platformOpsService";

interface Action {
  id: string;
  icon: LucideIcon;
  title: string;
  detail: ReactNode;
  button: string;
  /** What the person types to confirm. */
  phrase: string;
  confirm: string;
  run: () => string;
  disabled?: boolean;
  /** Not destructive (resuming). */
  calm?: boolean;
}

export function DangerSection() {
  const { paused, signOutBefore } = useOps();
  const canEdit = useCanEditPlatformSection("danger");
  const retention = usePlatformField("data.deletedSchoolDays").current as number;
  const gate = useCodeGate();
  const [pending, setPending] = useState<Action | null>(null);
  const purgeable = purgeCandidates(retention).length;

  const actions: Action[] = [
    paused
      ? { id: "resume", icon: PlayCircle, title: "Resume every school", detail: `Schools have been read-only since ${formatDateTime(paused.at)} (by ${paused.by}).`, button: "Resume schools", phrase: "RESUME", confirm: "Schools can make changes again.", run: () => (setPaused(false), "Schools can make changes again."), calm: true }
      : { id: "pause", icon: PauseCircle, title: "Pause every school", detail: "Every school becomes read-only: people can look, but nobody can save. Use it during an incident.", button: "Pause all schools", phrase: "PAUSE", confirm: "Every school becomes read-only until you resume.", run: () => (setPaused(true), "Every school is read-only now.") },
    { id: "sign-out", icon: LogOut, title: "Sign everyone out", detail: signOutBefore ? `Last done ${formatDateTime(signOutBefore)}. Everyone in every school must sign in again; the platform team stays signed in.` : "Everyone in every school must sign in again. The platform team stays signed in.", button: "Sign everyone out", phrase: "SIGN OUT", confirm: "Every school user is signed out on their next action.", run: () => (forceSignOutAll(), "Everyone in every school has been signed out.") },
    { id: "rotate", icon: KeyRound, title: "Rotate secrets", detail: "New gateway, email, AI and webhook secrets are issued and the old ones stop working. Partners using webhooks must update.", button: "Rotate secrets", phrase: "ROTATE", confirm: "Old secrets stop working immediately.", run: () => `${rotateSecrets()} secrets rotated.` },
    { id: "translations", icon: Languages, title: "Reset all translations", detail: "Every edited word goes back to the original. Schools' own word changes are not touched.", button: "Reset translations", phrase: "RESET", confirm: "Every platform translation edit is removed.", run: () => `${resetAllTranslations()} translation edits removed.` },
    { id: "purge", icon: Trash2, title: "Erase closed schools", detail: purgeable ? `${purgeable} closed ${purgeable === 1 ? "school has" : "schools have"} passed the ${retention}-day retention. Their data is erased for good.` : `No closed school has passed the ${retention}-day retention.`, button: "Erase now", phrase: "ERASE", confirm: "This can't be undone. Backups of these schools are deleted too.", run: () => `${purgeDeletedSchools(retention)} closed schools erased.`, disabled: !purgeable },
  ];

  return (
    <>
      <PlatformSectionHeading section="danger" />
      {paused && (
        <Callout tone="warning" icon={PauseCircle} title="Every school is read-only">
          Paused {formatDateTime(paused.at)} by {paused.by}.
        </Callout>
      )}
      <Card title="Emergency actions" className="border-danger/30 p-card" wrapHeader subtitle="Super Admins only. Each one asks for your 2-step code and a typed word, and is written to the audit log.">
        <ul className="divide-y divide-border">
          {actions.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <a.icon aria-hidden className={a.calm ? "mt-0.5 h-5 w-5 shrink-0 text-fg-muted" : "mt-0.5 h-5 w-5 shrink-0 text-danger"} />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-fg">{a.title}</p>
                  <p className="text-xs text-fg-muted">{a.detail}</p>
                </div>
              </div>
              {canEdit && (
                <Button variant="outline" size="sm" disabled={a.disabled} onClick={() => gate.ask(a.title, () => setPending(a))} className={a.calm ? undefined : "border-danger/50 text-danger hover:bg-danger-soft"}>
                  {a.button}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>
      {gate.dialog}
      <ConfirmDialog
        key={pending?.id ?? "none"}
        open={!!pending}
        onOpenChange={(o) => !o && setPending(null)}
        icon={pending?.icon}
        title={pending ? `${pending.title}?` : ""}
        description={pending?.confirm}
        confirmLabel={pending?.button}
        confirmText={pending?.phrase}
        variant={pending?.calm ? "default" : "danger"}
        onConfirm={() => {
          if (pending) {
            try {
              toast.success(pending.run());
            } catch (e) {
              toast.error((e as Error).message);
            }
          }
          setPending(null);
        }}
      />
    </>
  );
}
