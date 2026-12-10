import type { Guardian, GuardianLink, Relation } from "@/types/parents";

export function guardian(id: string, over: Partial<Guardian> = {}): Guardian {
  return {
    id,
    schoolId: "sch-1",
    firstName: "Sita",
    lastName: "Thapa",
    relationDefault: "mother",
    phones: [{ number: "+9779841000001", type: "mobile", isPrimary: true, verified: true, smsOptOut: false }],
    emailVerified: false,
    address: { province: "Bagmati", district: "Kathmandu", municipality: "Kathmandu", ward: "4", street: "Baluwatar" },
    preferredLanguage: "en",
    preferredChannel: "app",
    isPrimaryContactDefault: false,
    status: "active",
    tags: [],
    createdAt: "2026-01-01",
    createdBy: "seed",
    source: "admission",
    ...over,
  };
}

export function link(guardianId: string, studentId: string, relation: Relation, over: Partial<GuardianLink> = {}): GuardianLink {
  return {
    id: `${guardianId}:${studentId}`,
    guardianId,
    studentId,
    relation,
    isPrimaryContact: false,
    isFeePayer: false,
    canPickUp: true,
    hasCustody: true,
    livesWithStudent: true,
    receivesCommunications: true,
    order: 0,
    ...over,
  };
}
