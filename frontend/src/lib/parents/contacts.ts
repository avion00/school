import type { Guardian, GuardianLink, Relation } from "@/types/parents";
import { isMobile, phoneProblem } from "./phone";

export const DEFAULT_CONTACT_ORDER: Relation[] = ["mother", "father", "guardian", "grandparent", "sibling", "other"];

const verifiedMobile = (g: Pick<Guardian, "phones">) => g.phones.some((p) => p.verified && isMobile(p.number));

/**
 * Who the school contacts about a student: the primary-contact link, else the
 * first guardian in `order` (mother → father by default), else anyone with a
 * verified mobile, else the first linked guardian. Guardians who opted out of
 * communications are skipped while someone else can be reached.
 */
export function primaryContact(
  studentId: string,
  links: GuardianLink[],
  guardians: Map<string, Guardian> | Record<string, Guardian>,
  order: Relation[] = DEFAULT_CONTACT_ORDER,
): Guardian | null {
  const get = (id: string) => (guardians instanceof Map ? guardians.get(id) : guardians[id]);
  const mine = links
    .filter((l) => l.studentId === studentId)
    .map((l) => ({ link: l, g: get(l.guardianId) }))
    .filter((x): x is { link: GuardianLink; g: Guardian } => Boolean(x.g) && x.g!.status !== "archived");
  if (!mine.length) return null;
  const reachable = mine.filter((x) => x.link.receivesCommunications);
  const pool = reachable.length ? reachable : mine;
  const primary = pool.find((x) => x.link.isPrimaryContact);
  if (primary) return primary.g;
  const byOrder = [...pool].sort((a, b) => order.indexOf(a.link.relation) - order.indexOf(b.link.relation) || a.link.order - b.link.order);
  return byOrder.find((x) => verifiedMobile(x.g))?.g ?? byOrder[0].g;
}

export interface Reachability {
  phone: boolean;
  app: boolean;
  email: boolean;
  /** Any working channel. */
  reachable: boolean;
}

/** How the school can reach a guardian: verified mobile (not opted out of SMS), parent app, verified email. */
export function reachability(g: Pick<Guardian, "phones" | "accountId" | "email" | "emailVerified">, appActive = Boolean(g.accountId)): Reachability {
  const phone = g.phones.some((p) => p.verified && !p.smsOptOut && isMobile(p.number));
  const app = appActive;
  const email = Boolean(g.email && g.emailVerified);
  return { phone, app, email, reachable: phone || app || email };
}

/** Problems with a guardian's contact details, in plain words (empty when fine). */
export function validateGuardianContact(g: Pick<Guardian, "phones" | "email">): string[] {
  const problems: string[] = [];
  if (!g.phones.length) problems.push("Add at least one phone number.");
  g.phones.forEach((p, i) => {
    const why = phoneProblem(p.number);
    if (why) problems.push(`Phone ${i + 1}: ${why}`);
  });
  if (g.phones.length && g.phones.filter((p) => p.isPrimary).length !== 1) problems.push("Choose one primary phone.");
  if (g.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g.email)) problems.push("The email address isn't valid.");
  return problems;
}
