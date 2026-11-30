/**
 * The school's identity, from Settings › School Profile: used by the sidebar,
 * documents, previews and messages. Read at call time, so a change shows
 * everywhere at once.
 */
import { resolveValue } from "@/lib/settings/resolve";
import type { SettingsPatch, SettingValue, SettingKey } from "@/lib/settings/schema";
import { getSettingsState, schoolSetting } from "@/services/settingsStore";
import type { SettingsState } from "@/types/settings";

export interface Branding {
  name: string;
  nameNe: string;
  shortName: string;
  tagline: string;
  /** "Lalitpur, Nepal" */
  location: string;
  /** "Pulchowk, Lalitpur Metropolitan City-3, Lalitpur" */
  address: string;
  website: string;
  email: string;
  phone: string;
  logo: string | null;
  logoDark: string | null;
}

type Read = <K extends SettingKey>(key: K) => SettingValue<K>;

/** Reads the school's values, with unsaved changes on top when previewing. */
export const readWith = (draft?: SettingsPatch): Read =>
  draft ? (<K extends SettingKey>(key: K) => (key in draft && draft[key] !== undefined ? (draft[key] as SettingValue<K>) : schoolSetting(key))) : schoolSetting;

export function addressOf(read: Read): string {
  const municipality = [read("school.municipality"), read("school.ward")].filter(Boolean).join("-");
  return [read("school.street"), municipality, read("school.district")].filter(Boolean).join(", ");
}

export function branding(draft?: SettingsPatch): Branding {
  const read = readWith(draft);
  const name = read("school.name");
  return {
    name,
    nameNe: read("school.nameNe"),
    shortName: read("school.shortName") || name.split(" ")[0],
    tagline: read("school.motto"),
    location: [read("school.district"), "Nepal"].filter(Boolean).join(", "),
    address: addressOf(read),
    website: read("school.website"),
    email: read("school.email"),
    phone: read("school.phone"),
    logo: read("school.logo"),
    logoDark: read("school.logoDark") ?? read("school.logo"),
  };
}

export const schoolName = () => schoolSetting("school.name");
/** "SUNRISE": prefixes in QR codes and reference numbers. */
export const schoolCode = () => branding().shortName.toUpperCase().replace(/[^A-Z0-9]+/g, "-");
export const schoolSlug = () => schoolName().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "school";
export const emailDomain = () => schoolSetting("school.website").replace(/^(https?:\/\/)?(www\.)?/, "").replace(/\/.*$/, "") || "school.edu.np";
/** The name messages are signed with. */
export const senderName = () => schoolSetting("messaging.senderName");
/** "— Sunrise Academy" at the end of an SMS. */
export const smsSignature = () => `— ${senderName()}`;

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A person's uploaded signature, found by the name on their profile. */
export function signatureOf(name: string | null | undefined, state: SettingsState = getSettingsState()): string | null {
  if (!name) return null;
  const owner = Object.keys(state.user).find((id) => sameName(resolveValue(state, "profile.fullName", { userId: id }), name));
  return owner ? resolveValue(state, "profile.signature", { userId: owner }) : null;
}

/** The principal's signature picture: the school's, else the one on their profile. */
export const principalSignature = (draft?: SettingsPatch) => {
  const read = readWith(draft);
  return read("school.principalSignature") ?? signatureOf(read("school.principalName"));
};
