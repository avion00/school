/**
 * A school's web name and code. Sign-in doesn't ask for either: the account
 * decides the school (services/authService.ts). Pure.
 */
import type { School } from "@/types/tenancy";

export const SLUG_PATTERN = /^[a-z][a-z0-9-]{1,29}$/;
export const CODE_PATTERN = /^[A-Z0-9]{3,8}$/;

export const schoolAddress = (school: Pick<School, "slug">, baseDomain: string) => `https://${school.slug}.${baseDomain}`;
