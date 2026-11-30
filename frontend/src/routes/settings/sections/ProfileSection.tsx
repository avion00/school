import { useMemo } from "react";
import { Briefcase, CircleUser, ExternalLink, Mail, PenLine, Phone, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { useSession } from "@/components/access/useAccess";
import { Letterhead } from "@/components/reports/Letterhead";
import { DraftBar } from "@/components/settings/module/DraftBar";
import { ImageField } from "@/components/settings/module/ImageField";
import { SectionHeading } from "@/components/settings/module/SectionHeading";
import { SettingRow, SettingsCard } from "@/components/settings/module/SettingRow";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/input";
import { PersonHeroCard } from "@/components/ui/PersonHeroCard";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { PhotoUpload } from "@/components/ui/PhotoUpload";
import { StatusChip } from "@/components/ui/StatusChip";
import { useSettingsDraft } from "@/hooks/settings/useSettings";
import { useSchoolDocumentProfile } from "@/hooks/useSchoolDocumentProfile";
import { readImage } from "@/lib/settings/images";
import { accessInWords, accountDefaults, linkedRecords } from "@/services/accountService";

const KEYS = ["profile.photo", "profile.fullName", "profile.displayName", "profile.phone", "profile.email", "profile.designation", "profile.signature"] as const;

/** My Account › My Profile. */
export function ProfileSection() {
  const { user, roles } = useSession();
  const draft = useSettingsDraft("profile", KEYS, { level: "user" });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- both follow the acting user
  const { defaults, access, records } = useMemo(() => ({ defaults: accountDefaults(), access: accessInWords(), records: linkedRecords() }), [user, roles]);
  const school = useSchoolDocumentProfile().data;
  const v = draft.values;
  const name = v["profile.fullName"] || defaults.fullName;
  const phone = v["profile.phone"] || defaults.phone;
  const email = v["profile.email"] || defaults.email;
  const error = (key: (typeof KEYS)[number]) => draft.issueFor(key)?.message;

  const choosePhoto = async (file: File | undefined) => {
    if (!file) return draft.set("profile.photo", null);
    try {
      draft.set("profile.photo", await readImage(file, 320));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <>
      <SectionHeading section="profile" />
      <PersonHeroCard
        name={name}
        photoUrl={v["profile.photo"]}
        chips={access.roles.map((r) => (
          <StatusChip key={r.id} tone={`role-${r.color}`}>
            {r.name}
          </StatusChip>
        ))}
        facts={[
          { icon: Briefcase, label: "Designation", value: v["profile.designation"] || "Not set" },
          { icon: Phone, label: "Phone", value: phone || "Not set" },
          { icon: Mail, label: "Email", value: email || "Not set" },
        ]}
      />

      <SettingsCard title="Your details" icon={CircleUser}>
        <SettingRow settingKey="profile.photo" group error={error("profile.photo")} onReset={v["profile.photo"] ? () => draft.set("profile.photo", null) : undefined} resetLabel="Remove photo">
          <PhotoUpload name={name} value={v["profile.photo"] ? { url: v["profile.photo"] } : null} onChange={(p) => void choosePhoto(p?.file)} onError={(m) => toast.error(m)} />
        </SettingRow>
        <SettingRow settingKey="profile.fullName" error={error("profile.fullName")}>
          <Input value={name} onChange={(e) => draft.set("profile.fullName", e.target.value)} autoComplete="name" />
        </SettingRow>
        <SettingRow settingKey="profile.displayName" error={error("profile.displayName")}>
          <Input value={v["profile.displayName"]} onChange={(e) => draft.set("profile.displayName", e.target.value)} placeholder={name.split(" ")[0]} />
        </SettingRow>
        <SettingRow settingKey="profile.phone" error={error("profile.phone")}>
          <PhoneInput inputSize="default" value={phone} onChange={(e) => draft.set("profile.phone", e.target.value)} />
        </SettingRow>
        <SettingRow settingKey="profile.email" error={error("profile.email")}>
          <Input type="email" value={email} onChange={(e) => draft.set("profile.email", e.target.value)} autoComplete="email" />
        </SettingRow>
        <SettingRow settingKey="profile.designation" error={error("profile.designation")}>
          <Input value={v["profile.designation"]} onChange={(e) => draft.set("profile.designation", e.target.value)} />
        </SettingRow>
      </SettingsCard>

      <SettingsCard title="Signature" icon={PenLine}>
        <SettingRow settingKey="profile.signature" group stacked error={error("profile.signature")}>
          <div className="grid gap-grid xl:grid-cols-2">
            <ImageField value={v["profile.signature"]} onChange={(url) => draft.set("profile.signature", url)} alt="Your signature" maxSize={480} />
            <figure aria-label="How your signature prints" className="rounded-tile border border-border bg-surface p-4">
              {school && <Letterhead profile={school} layout="stacked" title="Certificate preview" />}
              <div className="mt-6 flex justify-end">
                <div className="w-40 text-center">
                  <div className="flex h-12 items-end justify-center">
                    {v["profile.signature"] ? <img src={v["profile.signature"]} alt="Your signature" className="max-h-12 max-w-full object-contain" /> : <span className="text-2xs text-fg-muted">No signature yet</span>}
                  </div>
                  <p className="mt-1 border-t border-fg/40 pt-1 text-xs font-medium text-fg">{name}</p>
                  <p className="text-2xs text-fg-muted">{v["profile.designation"] || access.roles[0]?.name}</p>
                </div>
              </div>
            </figure>
          </div>
        </SettingRow>
      </SettingsCard>

      <Card title="Your roles and access" icon={ShieldCheck} subtitle="Set by your administrator in Users & Access">
        <ul className="space-y-3">
          {access.roles.map((r) => (
            <li key={r.id} className="text-sm text-fg">
              <span className="font-semibold">{r.name}.</span> <span className="text-fg-muted">{r.description}</span>
            </li>
          ))}
        </ul>
        <ul className="mt-card-body grid gap-2 sm:grid-cols-2">
          {access.areas.map((a) => (
            <li key={a.module} className="rounded-control bg-surface-muted px-3 py-2">
              <p className="text-sm font-medium text-fg">{a.module}</p>
              <p className="text-xs text-fg-muted">
                You see {a.sees}. {a.can}
              </p>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Linked record" icon={ExternalLink}>
        {records.length ? (
          <ul className="space-y-2">
            {records.map((r) => (
              <li key={r.label}>
                {r.to ? (
                  <Link to={r.to} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
                    {r.label}
                    <ExternalLink aria-hidden className="h-3.5 w-3.5" />
                  </Link>
                ) : (
                  <span className="text-sm text-fg">{r.label}</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState compact title="No linked record" description="This account isn't linked to a teacher or student record." />
        )}
      </Card>

      <DraftBar draft={draft} successMessage="Profile saved." />
    </>
  );
}
