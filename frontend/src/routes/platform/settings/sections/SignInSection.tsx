import { AtSign, GraduationCap, KeyRound, Link2, LogIn, MessageSquareText, UserRound } from "lucide-react";

import { useCodeGate } from "@/components/platform/useCodeGate";
import { AppliesToBadge, ChoiceChips, PlatformField } from "@/components/platform/settings/PlatformField";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { useCanEditPlatformSection, usePlatformField } from "@/components/platform/settings/usePlatformSettings";
import { SettingRow, SettingsCard } from "@/components/settings/module/SettingRow";
import { Card } from "@/components/ui/card";
import { IDENTIFIERS, platformDef, USER_TYPES, validatePlatform, type IdentifierRules, type UserTypeId } from "@/lib/settings/platform/schema";
import { setDraft } from "@/services/platform/platformSettingsService";

const IDENTIFIER_LABEL = { username: "Username", email: "Email", phone: "Phone" } as const;

function Identifiers() {
  const { value, current, edited } = usePlatformField("signin.identifiers");
  const canEdit = useCanEditPlatformSection("sign-in");
  const rules = value as IdentifierRules;
  const set = (type: UserTypeId, next: string[]) => setDraft("signin.identifiers", { ...rules, [type]: next });
  return (
    <SettingRow
      settingKey="signin.identifiers"
      edited={edited}
      group
      stacked
      aside={<AppliesToBadge def={platformDef("signin.identifiers")} />}
      onReset={edited ? () => setDraft("signin.identifiers", current) : undefined}
      resetLabel="Undo this change"
      error={edited ? (validatePlatform("signin.identifiers", value) ?? undefined) : undefined}
    >
      <div className="divide-y divide-border rounded-tile border border-border">
        {USER_TYPES.map((t) => (
          <div key={t.value} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
            <span className="w-32 shrink-0 text-sm font-medium text-fg">{t.label}</span>
            <ChoiceChips label={`${t.label} can sign in with`} options={IDENTIFIERS.map((i) => ({ value: i, label: IDENTIFIER_LABEL[i] }))} value={rules[t.value]} onChange={(next) => set(t.value, next)} disabled={!canEdit} />
          </div>
        ))}
      </div>
    </SettingRow>
  );
}

/** The sign-in card as the chosen methods make it. */
function SignInPreview() {
  const rules = usePlatformField("signin.identifiers").value as IdentifierRules;
  const google = usePlatformField("signin.google").value as boolean;
  const magic = usePlatformField("signin.magicLink").value as boolean;
  const channels = usePlatformField("signin.otpChannels").value as string[];
  const staff = rules.staff.map((i) => IDENTIFIER_LABEL[i].toLowerCase());
  const placeholder = staff.length > 1 ? `${staff.slice(0, -1).join(", ")} or ${staff.at(-1)}` : (staff[0] ?? "username");
  return (
    <Card title="Preview" subtitle="School staff signing in" className="p-card xl:sticky xl:top-4">
      <div className="space-y-2.5 rounded-tile border border-border bg-surface p-4">
        <p className="flex items-center gap-2 text-sm font-semibold text-fg">
          <GraduationCap aria-hidden className="h-4 w-4 text-primary" />
          Sign in
        </p>
        <div className="flex h-9 items-center gap-2 rounded-control border border-border px-2.5 text-xs text-fg-muted">
          <UserRound aria-hidden className="h-3.5 w-3.5" />
          <span className="first-letter:uppercase">{placeholder}</span>
        </div>
        <div className="flex h-9 items-center gap-2 rounded-control border border-border px-2.5 text-xs text-fg-muted">
          <KeyRound aria-hidden className="h-3.5 w-3.5" />
          Password
        </div>
        <div className="flex h-9 items-center justify-center rounded-control bg-primary text-xs font-semibold text-primary-foreground">Sign in</div>
        {magic && (
          <p className="flex items-center justify-center gap-1.5 text-xs font-medium text-primary">
            <Link2 aria-hidden className="h-3.5 w-3.5" />
            Email me a sign-in link
          </p>
        )}
        <p className="text-center text-2xs text-fg-muted">Forgot password? Code by {channels.length ? channels.map((c) => (c === "sms" ? "SMS" : "email")).join(" or ") : "—"}</p>
      </div>
      <div className="mt-4 space-y-2 rounded-tile border border-border bg-surface p-4">
        <p className="text-xs font-medium text-fg-muted">Platform team</p>
        <div className="flex h-9 items-center gap-2 rounded-control border border-border px-2.5 text-xs text-fg-muted">
          <AtSign aria-hidden className="h-3.5 w-3.5" />
          {rules.platform.map((i) => IDENTIFIER_LABEL[i]).join(" or ")}
        </div>
        {google && <div className="flex h-9 items-center justify-center rounded-control border border-border text-xs font-medium text-fg">Sign in with Google</div>}
      </div>
    </Card>
  );
}

export function SignInSection() {
  const gate = useCodeGate();
  const google = usePlatformField("signin.google").value as boolean;
  return (
    <>
      <PlatformSectionHeading section="sign-in" />
      <div className="grid items-start gap-grid xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-grid">
          <SettingsCard title="Who signs in with what" icon={LogIn}>
            <Identifiers />
          </SettingsCard>
          <SettingsCard title="Codes and links" icon={MessageSquareText}>
            <PlatformField field="signin.otpChannels" />
            <PlatformField field="signin.magicLink" />
            <PlatformField field="signin.firstLoginChange" />
          </SettingsCard>
          <SettingsCard title="Google" icon={AtSign}>
            <PlatformField field="signin.google" />
            {google && <PlatformField field="signin.googleClientId" gate={gate.ask} />}
          </SettingsCard>
          <SettingsCard title="Usernames" icon={UserRound}>
            <PlatformField field="signin.studentUsernames" help="How a new school makes student usernames. Each school can change its own in Users → Security; the school's short code always comes first." />
          </SettingsCard>
        </div>
        <SignInPreview />
      </div>
      {gate.dialog}
    </>
  );
}
