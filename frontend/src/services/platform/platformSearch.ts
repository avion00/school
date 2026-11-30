/** The platform's search index: platform entities only. */
import { platformRoleName } from "@/lib/access/platform";
import { platformState } from "@/services/platform/platformStore";

export interface PlatformHit {
  id: string;
  kind: "school" | "person" | "page";
  title: string;
  subtitle: string;
  to: string;
}

export function searchPlatform(term: string, pages: { to: string; label: string }[] = []): PlatformHit[] {
  const wanted = term.trim().toLowerCase();
  const { schools, platformUsers, identities } = platformState();
  const all: PlatformHit[] = [
    ...schools.map((s): PlatformHit => ({ id: `school:${s.id}`, kind: "school", title: s.name, subtitle: `${s.code} · ${s.slug} · ${s.status}`, to: `/platform/schools/${s.id}` })),
    ...platformUsers.flatMap((u): PlatformHit[] => {
      const who = identities.find((i) => i.id === u.identityId);
      return who ? [{ id: `person:${who.id}`, kind: "person", title: who.name, subtitle: u.platformRoles.map(platformRoleName).join(", "), to: "/platform" }] : [];
    }),
    ...pages.map((p): PlatformHit => ({ id: `page:${p.to}`, kind: "page", title: p.label, subtitle: "Page", to: p.to })),
  ];
  return all.filter((h) => !wanted || `${h.title} ${h.subtitle}`.toLowerCase().includes(wanted)).slice(0, 20);
}
