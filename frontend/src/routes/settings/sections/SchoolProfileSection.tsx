import { useEffect, useState } from "react";
import { Contact, FileSignature, Image as ImageIcon, LayoutTemplate, MapPin, Plus, School, Sparkles, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { BrandingPreview } from "@/components/settings/module/BrandingPreview";
import { DraftBar } from "@/components/settings/module/DraftBar";
import { SettingField } from "@/components/settings/module/fields";
import { SectionHeading } from "@/components/settings/module/SectionHeading";
import { SettingRow, SettingsCard } from "@/components/settings/module/SettingRow";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Checkbox } from "@/components/ui/checkbox";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { useSettingsDraft } from "@/hooks/settings/useSettings";
import { readableShade } from "@/lib/settings/contrast";
import { colorFromImage } from "@/lib/settings/images";
import { sectionKeys, type SettingsPatch } from "@/lib/settings/schema";
import { letterheadStatus } from "@/lib/settings/validate";
import type { LetterheadFields } from "@/types/settings";

const KEYS = sectionKeys("school-profile");

const FIELD_LABEL: Record<keyof LetterheadFields, string> = {
  nameNe: "Name in Nepali",
  motto: "Motto",
  address: "Address",
  phone: "Phone",
  email: "Email",
  website: "Website",
  registrationNo: "Registration number",
  panNo: "PAN / VAT number",
};

/** The colour in an uploaded logo, offered as a theme colour (never applied by itself). */
function useLogoSuggestion(logo: string | null) {
  const [color, setColor] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setColor(null);
    if (logo) void colorFromImage(logo).then((c) => live && setColor(c && readableShade(c))).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [logo]);
  return color;
}

/** School › School Profile & Branding. */
export function SchoolProfileSection() {
  const draft = useSettingsDraft("school-profile", KEYS);
  const v = draft.values as Required<SettingsPatch>;
  const navigate = useNavigate();
  const status = letterheadStatus(v);
  const suggestion = useLogoSuggestion(v["school.logo"]);
  const f = (field: (typeof KEYS)[number], extra: Omit<Parameters<typeof SettingField<(typeof KEYS)[number]>>[0], "draft" | "field"> = {}) => <SettingField draft={draft} field={field} {...extra} />;
  const slots = v["letterhead.signatures"];
  const fields = v["letterhead.fields"];
  const setSlot = (i: number, patch: Partial<{ role: string; name: string }>) => draft.set("letterhead.signatures", slots.map((s, j) => (i === j ? { ...s, ...patch } : s)));

  return (
    <>
      <SectionHeading section="school-profile" />
      <div aria-live="polite">
        {status.complete ? (
          <Callout tone="info" title="Letterhead complete">
            Name, logo, address and phone are ready for printing.
          </Callout>
        ) : (
          <Callout tone="warning" title="Letterhead not complete yet">
            Still needed for printing: {status.missing.map((m) => m.label).join(", ")}.
          </Callout>
        )}
      </div>
      <div className="grid items-start gap-grid 2xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <div className="min-w-0 space-y-grid">
          <SettingsCard title="Identity" icon={School}>
            {f("school.name")}
            {f("school.nameNe")}
            {f("school.shortName")}
            {f("school.motto")}
            {f("school.code")}
            {f("school.registrationNo")}
            {f("school.panNo")}
            {f("school.establishedYear")}
            {f("school.type")}
            {f("school.level", { as: "select" })}
          </SettingsCard>
          <SettingsCard title="Address" icon={MapPin}>
            {f("school.province", { as: "select" })}
            {f("school.district")}
            {f("school.municipality")}
            {f("school.ward")}
            {f("school.street")}
            {f("school.mapLink", { type: "url" })}
          </SettingsCard>
          <SettingsCard title="Contact" icon={Contact}>
            {f("school.phone", { type: "tel" })}
            {f("school.altPhone", { type: "tel" })}
            {f("school.email", { type: "email" })}
            {f("school.website")}
            {f("school.facebook")}
            {f("school.youtube")}
          </SettingsCard>
          <SettingsCard title="People" icon={FileSignature}>
            {f("school.principalName")}
            {f("school.principalSignature")}
            {f("school.stamp")}
          </SettingsCard>
          <SettingsCard title="Brand" icon={ImageIcon}>
            {f("school.logo")}
            {suggestion && (
              <div className="flex flex-wrap items-center gap-3 py-4" role="status">
                <Sparkles aria-hidden className="h-5 w-5 text-ai" />
                <span aria-hidden className="h-6 w-6 rounded-pill border border-border" style={{ background: suggestion }} />
                <p className="min-w-0 grow basis-[12rem] text-sm text-fg">
                  Your logo's colour is <span className="font-mono">{suggestion}</span>. It is only a suggestion.
                </p>
                <Button variant="ai-outline" size="sm" shape="pill" onClick={() => navigate(`/settings/appearance?suggest=${encodeURIComponent(suggestion)}`)}>
                  Suggest theme colour from logo
                </Button>
              </div>
            )}
            {f("school.logoDark")}
            {f("school.favicon")}
          </SettingsCard>
          <SettingsCard title="Letterhead designer" icon={LayoutTemplate}>
            {f("letterhead.layout")}
            <SettingRow settingKey="letterhead.fields" stacked group edited={"letterhead.fields" in draft.patch}>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                {(Object.keys(FIELD_LABEL) as (keyof LetterheadFields)[]).map((key) => (
                  <label key={key} className="flex items-center gap-2.5 text-sm text-fg">
                    <Checkbox checked={fields[key]} onCheckedChange={(on) => draft.set("letterhead.fields", { ...fields, [key]: on === true })} />
                    {FIELD_LABEL[key]}
                  </label>
                ))}
              </div>
            </SettingRow>
            {f("letterhead.footer")}
            <SettingRow settingKey="letterhead.signatures" stacked group edited={"letterhead.signatures" in draft.patch} error={draft.issueFor("letterhead.signatures")?.message}>
              <ul className="space-y-2">
                {slots.map((slot, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-2">
                    <Input aria-label={`Signature line ${i + 1}: post`} value={slot.role} onChange={(e) => setSlot(i, { role: e.target.value })} placeholder="Post" className="w-full sm:w-48" />
                    <Input aria-label={`Signature line ${i + 1}: name`} value={slot.name} onChange={(e) => setSlot(i, { name: e.target.value })} placeholder="Name (optional)" className="min-w-0 flex-1" />
                    <IconButton icon={Trash2} label={`Remove signature line ${i + 1}`} size="sm" onClick={() => draft.set("letterhead.signatures", slots.filter((_, j) => j !== i))} />
                  </li>
                ))}
              </ul>
              <Button variant="outline" size="xs" shape="pill" className="mt-2" disabled={slots.length >= 6} onClick={() => draft.set("letterhead.signatures", [...slots, { role: "", name: "" }])}>
                <Plus aria-hidden />
                Add signature line
              </Button>
            </SettingRow>
          </SettingsCard>
        </div>
        <div className="min-w-0 2xl:sticky 2xl:top-4">
          <BrandingPreview draft={v} />
        </div>
      </div>
      <DraftBar draft={draft} permission="settings.school-profile.edit" confirmTitle="Save the school profile?" confirmDescription="Documents show the new details the next time they are opened." successMessage="School profile saved." />
    </>
  );
}
