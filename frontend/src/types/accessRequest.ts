import type { Permission } from "@/lib/access/permissions";

export type AccessDuration = "today" | "week" | "until" | "permanent";

export interface AccessRequestInput {
  permission: Permission;
  /** The page or action in plain words ("Viewing Fee Reports"). */
  what: string;
  /** Where to go once allowed. */
  route: string;
  reason: string;
  duration: AccessDuration;
  /** With "until": the last day. */
  until?: string | null;
}

export interface AccessRequest {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  userId: string;
  userName: string;
  permission: Permission;
  what: string;
  route: string;
  reason: string;
  duration: AccessDuration;
  validUntil: string | null;
  status: "pending" | "approved" | "denied";
  requestedAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  note: string;
}
