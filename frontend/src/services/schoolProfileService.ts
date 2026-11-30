/**
 * What goes on the school's printed documents: name, logo, contact, signatures
 * and stamp. A thin wrapper over Settings › School Profile (the settings store
 * on demo data, the server's school profile with mocks off).
 */
import { scopedService } from "@/services/tenantClient";
import { fileObjectUrl } from "@/api/files";
import { get } from "@/api/http";
import type { SchoolProfile } from "@/api/settings";
import type { SettingsPatch } from "@/lib/settings/schema";
import { branding, principalSignature, readWith, signatureOf } from "@/services/branding";
import { mockRequest, QUICK_DELAY, USE_MOCKS } from "@/services/source";
import type { SchoolDocumentProfile } from "@/types/reports";

/** The profile in force, with unsaved changes on top for previews. */
export function schoolProfileNow(draft?: SettingsPatch): SchoolDocumentProfile {
  const read = readWith(draft);
  const school = branding(draft);
  const show = read("letterhead.fields");
  const principal = read("school.principalName");
  const district = read("school.district");
  const contact = [
    show.address ? school.address : "",
    show.phone ? school.phone : "",
    show.email ? school.email : "",
    show.website ? school.website : "",
    show.registrationNo && read("school.registrationNo") ? `Regd. No. ${read("school.registrationNo")}` : "",
    show.panNo && read("school.panNo") ? `PAN ${read("school.panNo")}` : "",
  ].filter(Boolean);
  return {
    name: school.name,
    nameNe: show.nameNe ? school.nameNe : "",
    tagline: school.tagline,
    motto: show.motto ? school.tagline : "",
    address: school.address,
    contactLine: contact.join(" · "),
    phone: school.phone,
    email: school.email,
    website: school.website,
    logoUrl: school.logo,
    headerLayout: read("letterhead.layout"),
    footer: read("letterhead.footer"),
    principal,
    signatures: read("letterhead.signatures").map((s) => {
      const name = s.name || (s.role === "Principal" ? principal : "");
      return { role: s.role, name, imageUrl: s.role === "Principal" ? principalSignature(draft) : signatureOf(name) };
    }),
    stamp: { top: school.name.toUpperCase(), bottom: district.toUpperCase() },
    stampImage: read("school.stamp"),
  };
}

async function fromServer(): Promise<SchoolDocumentProfile> {
  const base = schoolProfileNow();
  const data = await get<SchoolProfile>("/settings/school/");
  const name = data.name || base.name;
  const principal = data.principal_name || "";
  const logo = data.logo?.download_url ? await fileObjectUrl(data.logo.download_url).catch(() => null) : null;
  const address = [data.address, data.city, data.country].filter(Boolean).join(", ");
  return {
    ...base,
    name,
    nameNe: "",
    motto: "",
    tagline: "",
    address,
    contactLine: [address, data.phone, data.email].filter(Boolean).join(" · "),
    phone: data.phone ?? "",
    email: data.email ?? "",
    website: data.website || base.website,
    logoUrl: logo,
    principal,
    signatures: base.signatures.map((s) => (s.role === "Principal" ? { ...s, name: principal } : s)),
    stamp: { top: name.toUpperCase(), bottom: (data.city ?? "").toUpperCase() },
  };
}

export const schoolProfileService = scopedService({
  getProfile: () => (USE_MOCKS ? mockRequest(() => schoolProfileNow(), schoolProfileNow(), QUICK_DELAY) : fromServer()),
});
