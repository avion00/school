import type { NavGroup, NavItem } from "@/config/sidebarConfig";

/**
 * Drops items (and children) the user can't access, then empty groups. `open`
 * checks the page itself; a parent stays while any of its children does.
 */
export function filterNav(groups: NavGroup[], can: (perm: string) => boolean, open?: (to: string) => boolean): NavGroup[] {
  const permitted = (i: { perm?: string }) => !i.perm || can(i.perm);
  /** The item as this user gets it: its page, or its fallback page, or nothing. */
  const reach = <T extends Pick<NavItem, "to" | "kind" | "fallback" | "perm">>(i: T): T | null => {
    if (!permitted(i)) return null;
    if (!open || i.kind === "logout" || open(i.to)) return i;
    return i.fallback && open(i.fallback) ? { ...i, to: i.fallback } : null;
  };
  return groups
    .map((g) => ({
      ...g,
      items: g.items.flatMap((i): NavItem[] => {
        if (!i.children) {
          const item = reach(i);
          return item ? [item] : [];
        }
        if (!permitted(i)) return [];
        const children = i.children.flatMap((c) => reach(c) ?? []);
        return children.length ? [{ ...i, children }] : [];
      }),
    }))
    .filter((g) => g.items.length > 0);
}

function matches(pathname: string, to: string) {
  return pathname === to || pathname.startsWith(`${to}/`);
}

/**
 * The single nav href that should look active for `pathname`: the longest
 * link that equals it or is a parent path of it. Picking one means only one
 * item is ever highlighted (so the indicator can slide between items).
 * An item's `activeOn` pattern wins over the prefix rule (detail pages).
 */
export function activeHref(pathname: string, groups: NavGroup[]): string | null {
  let best: string | null = null;
  let explicit: string | null = null;
  const consider = (item: Pick<NavItem, "to" | "kind" | "activeOn">) => {
    if (item.kind === "logout") return;
    if (!explicit && item.activeOn?.test(pathname)) explicit = item.to;
    if (matches(pathname, item.to) && (!best || item.to.length > best.length)) best = item.to;
  };
  for (const g of groups) {
    for (const item of g.items) {
      if (item.children?.length) item.children.forEach(consider);
      else consider(item);
    }
  }
  return explicit ?? best;
}

/** The expandable parent whose child is active, if any. */
export function activeParent(groups: NavGroup[], href: string | null): string | null {
  if (!href) return null;
  for (const g of groups) {
    for (const item of g.items) {
      if (item.children?.some((c) => c.to === href)) return item.to;
    }
  }
  return null;
}
