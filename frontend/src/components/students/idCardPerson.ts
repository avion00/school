/**
 * What a student's ID card shows and encodes. One builder for the printed
 * cards (Students › ID Cards) and the student app's digital card, so the QR
 * payload ("School|Admission no.|Name") is always the same.
 */
import type { IdCardPerson } from "@/components/ui/IdCard";
import { formatDateDMY } from "@/components/students/meta";
import type { IdCardData } from "@/types/student";

export const idCardQr = (school: string, admissionNo: string, name: string) => `${school}|${admissionNo}|${name}`;

export function idCardPerson(d: IdCardData, school: string): IdCardPerson {
  return {
    name: d.name,
    subtitle: `${d.className} · Section ${d.section ?? "—"}${d.roll !== null ? ` · Roll ${d.roll}` : ""}`,
    idNo: d.admissionNo,
    dateOfBirth: formatDateDMY(d.dateOfBirth),
    bloodGroup: d.bloodGroup,
    phone: d.phone,
    emergencyPhone: d.emergencyPhone,
    address: d.address,
    photoUrl: d.photoUrl,
    qrValue: idCardQr(school, d.admissionNo, d.name),
  };
}

/** "2025–26" → "2026": cards are valid until the year after the session starts. */
export const idCardValidTill = (yearName: string) => (yearName.split(/[–-]/)[0] ? String(Number(yearName.split(/[–-]/)[0]) + 1) : "—");
