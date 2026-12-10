/**
 * Search and quick actions (Ctrl/⌘ K): a combobox over everything the person
 * may open. ↑ ↓ move, Enter opens, Tab jumps between groups, Escape closes.
 */
import { tenantKey } from "@/lib/tenancy/storage";
import { samplePeople } from "@/services/platform/sample";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { motion } from "framer-motion";
import { Banknote, BarChart3, BadgeCheck, CalendarClock, HandCoins, HeartHandshake, Bell, BookOpen, CalendarDays, ClipboardList, Clock3, CornerDownLeft, FileText, Flag, GraduationCap, History, Layers, Megaphone, Search, Settings, UserRound, UsersRound, Wand2, X, type LucideIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { useSession } from "@/components/access/useAccess";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/icon-button";
import { IconTile } from "@/components/ui/IconTile";
import { ListSkeleton } from "@/components/ui/ListItem";
import { fadeIn, indicatorSpring, popIn } from "@/lib/motion";
import { GROUP_LABEL, type SearchDoc, type SearchGroup, type SearchKind } from "@/lib/search/types";
import { cn } from "@/lib/utils";
import { recentRoutes } from "@/services/recentRoutes";
import type { searchService as Service } from "@/services/searchService";

const ICON: Record<SearchKind, LucideIcon> = {
  student: GraduationCap,
  parent: UsersRound,
  teacher: UserRound,
  staff: UserRound,
  class: Layers,
  subject: BookOpen,
  house: Flag,
  receipt: Banknote,
  invoice: FileText,
  exam: ClipboardList,
  report: BarChart3,
  notice: Megaphone,
  event: CalendarDays,
  setting: Settings,
  page: FileText,
  action: Wand2,
  appointment: CalendarClock,
  visitor: BadgeCheck,
  volunteer: HeartHandshake,
  aid: HandCoins,
};

const recentKey = (userId: string) => tenantKey(`recent-searches:${userId}`);

interface Saved {
  searches: string[];
  /** Result ids opened, newest first (they rank higher). */
  opened: string[];
}

const readSaved = (userId: string): Saved => {
  try {
    return { searches: [], opened: [], ...(JSON.parse(window.localStorage.getItem(recentKey(userId)) ?? "{}") as Partial<Saved>) };
  } catch {
    return { searches: [], opened: [] };
  }
};

function remember(userId: string, query: string, id: string) {
  const saved = readSaved(userId);
  const keep = (list: string[], value: string, n: number) => (value ? [value, ...list.filter((x) => x !== value)].slice(0, n) : list);
  try {
    window.localStorage.setItem(recentKey(userId), JSON.stringify({ searches: keep(saved.searches, query.trim(), 5), opened: keep(saved.opened, id, 12) }));
  } catch {
    /* Not remembered. */
  }
}

interface Section {
  key: string;
  label: string;
  docs: SearchDoc[];
  more?: number;
}

export function CommandPalette({ open, onOpenChange, initialQuery = "" }: { open: boolean; onOpenChange: (open: boolean) => void; initialQuery?: string }) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      {/* Entrance only: an exit animation never finishes once the sliding selection has moved,
          which would leave an invisible dialog over the app. */}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay asChild>
          <motion.div variants={fadeIn} initial="hidden" animate="show" className="fixed inset-0 z-50 bg-fg/40 backdrop-blur-[1px]" />
        </DialogPrimitive.Overlay>
        <DialogPrimitive.Content aria-describedby={undefined} className="fixed inset-0 z-50 focus:outline-none sm:inset-x-0 sm:bottom-auto sm:top-[10vh] sm:mx-auto sm:w-full sm:max-w-2xl sm:px-4">
          <motion.div variants={popIn} initial="hidden" animate="show" className="flex h-full flex-col overflow-hidden bg-surface shadow-pop sm:h-auto sm:max-h-[75vh] sm:rounded-card sm:border sm:border-border">
            <DialogPrimitive.Title className="sr-only">Search and quick actions</DialogPrimitive.Title>
            <Palette initialQuery={initialQuery} onClose={() => onOpenChange(false)} />
          </motion.div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function Palette({ initialQuery, onClose }: { initialQuery: string; onClose: () => void }) {
  const { user } = useSession();
  const navigate = useNavigate();
  const [query, setQuery] = useState(initialQuery);
  const [service, setService] = useState<typeof Service | null>(null);
  const [active, setActive] = useState(0);
  const [saved] = useState(() => readSaved(user.id));
  const base = useId();
  const list = useRef<HTMLDivElement>(null);

  // The index is built (or brought up to date) each time the palette opens.
  useEffect(() => {
    let live = true;
    void import("@/services/searchService").then(async ({ searchService }) => {
      await searchService.refresh();
      if (live) setService(() => searchService);
    });
    return () => {
      live = false;
    };
  }, []);

  const sections: Section[] = useMemo(() => {
    if (!service) return [];
    if (query.trim()) return service.query(query, saved.opened).map((g) => ({ key: g.group, label: GROUP_LABEL[g.group as SearchGroup], docs: g.hits.map((h) => h.doc), more: g.total - g.hits.length }));
    const recent = recentRoutes(user.id).map((r): SearchDoc => ({ id: `visited:${r.path}`, group: "pages", kind: "page", title: r.name, subtitle: r.path, route: r.path }));
    return [
      { key: "starters", label: "Quick actions", docs: service.starters().slice(0, 5) },
      { key: "visited", label: "Recently visited", docs: recent },
    ].filter((s) => s.docs.length);
  }, [service, query, saved, user.id]);

  const flat = sections.flatMap((s) => s.docs);
  useEffect(() => setActive(0), [query]);
  const current = Math.min(active, Math.max(0, flat.length - 1));
  useEffect(() => {
    list.current?.querySelector(`[data-index="${current}"]`)?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const choose = (doc: SearchDoc) => {
    remember(user.id, query, doc.id);
    onClose();
    navigate(doc.route);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!flat.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((current + (e.key === "ArrowDown" ? 1 : flat.length - 1)) % flat.length);
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setActive(e.key === "Home" ? 0 : flat.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(flat[current]);
    } else if (e.key === "Tab" && sections.length > 1) {
      // Tab moves between groups; the list itself is reached with the arrows.
      e.preventDefault();
      const starts = sections.map((_, i) => sections.slice(0, i).reduce((n, s) => n + s.docs.length, 0));
      const at = starts.filter((s) => s <= current).length - 1;
      setActive(starts[(at + (e.shiftKey ? starts.length - 1 : 1)) % starts.length]);
    }
  };

  let index = 0;
  return (
    <>
      <div className="flex items-center gap-3 border-b border-border px-4">
        <Search aria-hidden className="h-5 w-5 shrink-0 text-fg-muted" />
        <input
          autoFocus
          role="combobox"
          aria-label="Search students, records, pages and actions"
          aria-expanded={flat.length > 0}
          aria-controls={`${base}-list`}
          aria-activedescendant={flat.length ? `${base}-${current}` : undefined}
          aria-autocomplete="list"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={`Search, or type “collect fee for ${samplePeople().first}”…`}
          className="h-14 min-w-0 flex-1 bg-transparent text-base text-fg placeholder:text-fg-muted focus:outline-none"
        />
        <DialogPrimitive.Close asChild>
          <IconButton icon={X} label="Close search" size="sm" />
        </DialogPrimitive.Close>
      </div>

      <div ref={list} className="min-h-0 flex-1 overflow-y-auto p-2 sm:min-h-[18rem]">
        {!service ? (
          <ListSkeleton rows={5} className="px-2" />
        ) : !flat.length ? (
          <EmptyState
            icon={Search}
            title={query.trim() ? `Nothing matches “${query.trim()}”` : "Start typing"}
            description="Try a name, a receipt number, a report, a setting, or a command such as “mark attendance 8A”."
            compact
          />
        ) : (
          <>
            {!query.trim() && saved.searches.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 px-2 pb-2">
                <span className="flex items-center gap-1 text-2xs font-semibold uppercase tracking-wider text-fg-muted">
                  <Clock3 aria-hidden className="h-3.5 w-3.5" />
                  Recent
                </span>
                {saved.searches.map((s) => (
                  <Button key={s} size="xs" shape="pill" variant="outline" onClick={() => setQuery(s)}>
                    {s}
                  </Button>
                ))}
              </div>
            )}
            <div id={`${base}-list`} role="listbox" aria-label="Results">
              {sections.map((section) => (
                <div key={section.key} role="group" aria-labelledby={`${base}-g-${section.key}`} className="pb-1">
                  <p id={`${base}-g-${section.key}`} className="flex items-center gap-2 px-2 pb-1 pt-2 text-2xs font-semibold uppercase tracking-wider text-fg-muted">
                    {section.key === "visited" && <History aria-hidden className="h-3.5 w-3.5" />}
                    {section.label}
                    {!!section.more && <span className="font-normal normal-case">+{section.more} more</span>}
                  </p>
                  {section.docs.map((doc) => {
                    const i = index++;
                    const selected = i === current;
                    return (
                      <div
                        key={doc.id}
                        id={`${base}-${i}`}
                        data-index={i}
                        role="option"
                        aria-selected={selected}
                        onMouseMove={() => !selected && setActive(i)}
                        onClick={() => choose(doc)}
                        className="relative flex cursor-pointer items-center gap-3 rounded-tile px-2 py-2"
                      >
                        {selected && <motion.span layoutId={`${base}-active`} transition={indicatorSpring} aria-hidden className="absolute inset-0 rounded-tile bg-primary-soft" />}
                        <IconTile icon={doc.id.startsWith("visited:") ? Bell : ICON[doc.kind]} size="sm" className={cn("relative", selected && "bg-surface")} />
                        <span className="relative min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-fg">{doc.title}</span>
                          {doc.subtitle && <span className="block truncate text-xs text-fg-muted">{doc.subtitle}</span>}
                        </span>
                        {selected && <CornerDownLeft aria-hidden className="relative h-4 w-4 text-primary" />}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      <p className="hidden gap-4 border-t border-border px-4 py-2 text-2xs text-fg-muted sm:flex">
        <span>↑ ↓ move</span>
        <span>Enter open</span>
        <span>Tab next group</span>
        <span>Esc close</span>
        <span aria-live="polite" className="ml-auto">
          {service && query.trim() ? `${flat.length} results` : ""}
        </span>
      </p>
    </>
  );
}
