/** A house at a glance, the leaderboard that re-sorts as points change, and the latest awards. */
import { motion } from "framer-motion";
import { ArrowRight, History, Pencil, Plus, Trophy, Users } from "lucide-react";
import { Link } from "react-router-dom";

import { HOUSE_BG } from "@/components/academics/state";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { Button } from "@/components/ui/button";
import { Card, CardMenu, type CardMenuItem } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { useFormat } from "@/hooks/useFormat";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { HouseColor } from "@/types/academics";
import type { academicsHousesService } from "@/services/academicsLearningService";

export type HouseBoard = NonNullable<Awaited<ReturnType<typeof academicsHousesService.getHouses>>>;
export type HouseView = HouseBoard["houses"][number];

const SOFT: Record<HouseColor, string> = { "series-1": "bg-house-1/10 text-house-1", "series-2": "bg-house-2/10 text-house-2", "series-3": "bg-house-3/10 text-house-3", "series-4": "bg-house-4/10 text-house-4", "series-5": "bg-house-5/10 text-house-5" };

/** The house's first letter on its colour: a simple crest. */
export function HouseCrest({ name, color, size = "md" }: { name: string; color: HouseColor; size?: "sm" | "md" }) {
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center rounded-tile font-semibold", SOFT[color], size === "md" ? "h-11 w-11 text-lg" : "h-8 w-8 text-sm")}>
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

const ORDINAL: Record<number, string> = { 2: "nd", 3: "rd" };

function RankBadge({ rank }: { rank: number }) {
  const format = useFormat();
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-xs font-semibold tabular", rank === 1 ? "bg-warning-soft text-warning" : "bg-surface-muted text-fg-muted")}>
      {rank === 1 && <Trophy className="h-3 w-3" aria-hidden />}
      {rank === 1 ? "Leading" : `${format.number(rank)}${ORDINAL[rank] ?? "th"} place`}
    </span>
  );
}

export function HouseCard({
  house,
  rank,
  showMembers,
  canManage,
  onMembers,
  onPoints,
  onEdit,
  onAward,
}: {
  house: HouseView;
  rank: number;
  showMembers: boolean;
  canManage: boolean;
  onMembers: () => void;
  onPoints: () => void;
  onEdit: () => void;
  onAward: () => void;
}) {
  const format = useFormat();
  const leaders = [...house.captains.map((p) => ({ ...p, role: "Captain" })), ...house.viceCaptains.map((p) => ({ ...p, role: "Vice-captain" }))];
  const boysShare = house.members ? (house.boys / house.members) * 100 : 0;
  const menu: CardMenuItem[] = [
    ...(showMembers ? [{ label: "View members", icon: Users, onSelect: onMembers }] : []),
    { label: "Points history", icon: History, onSelect: onPoints },
    ...(canManage ? [{ label: "Award points", icon: Plus, onSelect: onAward }, { label: "Edit house", icon: Pencil, onSelect: onEdit }] : []),
  ];

  return (
    <Card className="group relative flex h-full flex-col overflow-hidden transition-[transform,box-shadow] duration-normal hover:-translate-y-0.5 hover:shadow-pop">
      <div aria-hidden className={cn("absolute inset-x-0 top-0 h-1", HOUSE_BG[house.colorToken])} />
      <div className="flex flex-1 flex-col gap-5 p-card">
        <div className="flex items-start gap-3">
          <HouseCrest name={house.name} color={house.colorToken} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-semibold text-fg">{house.name}</h2>
            <p className="truncate text-sm text-fg-muted">{house.motto || "No motto yet"}</p>
          </div>
          <CardMenu items={menu} label={`Options for ${house.name}`} />
        </div>

        <div className="flex items-end justify-between gap-3">
          <button type="button" onClick={onPoints} className="rounded-control text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50">
            <span className="block text-xs text-fg-muted">Points</span>
            <span className="block text-3xl font-semibold leading-tight tabular text-fg">{format.number(house.points)}</span>
          </button>
          <RankBadge rank={rank} />
        </div>

        <button type="button" onClick={onMembers} disabled={!showMembers} className="space-y-1.5 rounded-control text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 enabled:hover:opacity-90">
          <span className="flex items-baseline justify-between text-sm">
            <span className="text-fg-muted">Members</span>
            <span className="font-semibold tabular text-fg">{showMembers ? format.number(house.members) : "—"}</span>
          </span>
          {showMembers && (
            <>
              <span className="flex h-1.5 overflow-hidden rounded-pill bg-surface-muted" aria-hidden>
                <span className="h-full bg-info/70" style={{ width: `${boysShare}%` }} />
                <span className="h-full flex-1 bg-house-5/60" />
              </span>
              <span className="flex justify-between text-xs tabular text-fg-muted">
                <span>{format.number(house.boys)} boys</span>
                <span>{format.number(house.girls)} girls</span>
              </span>
            </>
          )}
        </button>

        <dl className="mt-auto space-y-3 border-t border-border pt-4 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-xs text-fg-muted">House masters</dt>
            <dd className="min-w-0 text-right">
              {house.masters.length ? (
                <span className="flex items-center justify-end gap-2">
                  <AvatarGroup items={house.masters.map((m) => ({ id: m.id, name: m.name, imageUrl: m.photoUrl ?? undefined }))} maxVisible={3} size="sm" />
                </span>
              ) : canManage ? (
                <button type="button" onClick={onEdit} className="text-xs font-medium text-warning hover:underline">
                  Assign
                </button>
              ) : (
                <span className="text-xs text-warning">Not assigned</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="sr-only">Captain and vice-captain</dt>
            <dd>
              {leaders.length ? (
                <ul className="space-y-2">
                  {leaders.map((p) => (
                    <li key={p.id} className="flex items-center gap-2.5">
                      <AvatarGroup items={[{ id: p.id, name: p.name, imageUrl: p.photoUrl ?? undefined }]} size="sm" />
                      <Link to={`/students/${p.id}`} className="min-w-0 flex-1 truncate font-medium text-fg hover:text-primary">
                        {p.name}
                      </Link>
                      <span className="shrink-0 text-xs text-fg-muted">{p.role}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-fg-muted">
                  No captain chosen
                  {canManage && (
                    <>
                      {" · "}
                      <button type="button" onClick={onEdit} className="font-medium text-primary hover:underline">
                        Choose
                      </button>
                    </>
                  )}
                </p>
              )}
            </dd>
          </div>
        </dl>
      </div>
    </Card>
  );
}

export function HouseLeaderboard({ houses, onOpen }: { houses: { id: string; name: string; colorToken: HouseColor; points: number }[]; onOpen?: (houseId: string) => void }) {
  const format = useFormat();
  const ranked = [...houses].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  const top = Math.max(1, ...ranked.map((h) => h.points));
  const rank = (points: number) => ranked.findIndex((h) => h.points === points) + 1;
  return (
    <ol className="space-y-1" aria-label="House standings" aria-live="polite">
      {ranked.map((h) => (
        <motion.li key={h.id} layout="position" transition={{ duration: DURATION.slow, ease: EASE_OUT }}>
          <button type="button" onClick={() => onOpen?.(h.id)} className="flex w-full items-center gap-3 rounded-tile px-2 py-2.5 text-left transition-colors duration-fast hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50">
            <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-pill text-xs font-semibold tabular", rank(h.points) === 1 ? "bg-warning-soft text-warning" : "text-fg-muted")}>{format.number(rank(h.points))}</span>
            <HouseCrest name={h.name} color={h.colorToken} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate text-sm font-medium text-fg">{h.name}</span>
                <span className="text-sm font-semibold tabular text-fg">
                  {format.number(h.points)}
                  <span className="sr-only"> points</span>
                </span>
              </span>
              <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-pill bg-surface-muted">
                <motion.span className={cn("block h-full w-full origin-left rounded-pill", HOUSE_BG[h.colorToken])} initial={{ scaleX: 0 }} animate={{ scaleX: Math.max(0, h.points) / top }} transition={{ duration: DURATION.slow, ease: EASE_OUT }} />
              </span>
            </span>
          </button>
        </motion.li>
      ))}
    </ol>
  );
}

/** The latest awards, newest first. */
export function RecentPoints({ data, limit = 6, onAll }: { data: HouseBoard; limit?: number; onAll: () => void }) {
  const format = useFormat();
  const color = new Map(data.houses.map((h) => [h.id, h.colorToken]));
  const rows = data.ledger.slice(0, limit);
  return (
    <Card
      title="Recent Points"
      subtitle="The latest awards and corrections"
      actions={
        data.ledger.length > limit ? (
          <Button size="sm" variant="ghost" shape="pill" onClick={onAll}>
            View all <ArrowRight aria-hidden />
          </Button>
        ) : undefined
      }
    >
      {rows.length ? (
        <ul className="divide-y divide-border">
          {rows.map((e) => (
            <li key={e.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
              <HouseCrest name={e.house} color={color.get(e.houseId) ?? "series-1"} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-fg">{e.reason}</span>
                <span className="block truncate text-xs text-fg-muted">
                  {e.house} · {format.date(e.date, { style: "dayMonth" })}
                  {e.eventTitle ? ` · ${e.eventTitle}` : ""}
                </span>
              </span>
              <span className={cn("shrink-0 rounded-pill px-2 py-0.5 text-sm font-semibold tabular", e.points < 0 ? "bg-danger-soft text-danger" : "bg-success-soft text-success")}>
                {e.points > 0 ? "+" : "−"}
                {format.number(Math.abs(e.points))}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No points yet" description="Award points to start the ledger." compact />
      )}
    </Card>
  );
}
