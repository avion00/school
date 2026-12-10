/** A house at a glance, and the leaderboard that re-sorts as points change. */
import { motion } from "framer-motion";
import { Pencil, Star, Users } from "lucide-react";
import { Link } from "react-router-dom";

import { HOUSE_BG } from "@/components/academics/state";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useFormat } from "@/hooks/useFormat";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { academicsHousesService } from "@/services/academicsLearningService";

export type HouseBoard = NonNullable<Awaited<ReturnType<typeof academicsHousesService.getHouses>>>;
export type HouseView = HouseBoard["houses"][number];

export function HouseCard({ house, showMembers, canManage, onMembers, onPoints, onEdit }: { house: HouseView; showMembers: boolean; canManage: boolean; onMembers: () => void; onPoints: () => void; onEdit: () => void }) {
  const format = useFormat();
  const leaders = [...house.captains, ...house.viceCaptains];
  const figure = "block w-full rounded-tile bg-surface-muted/70 px-3 py-2 text-left transition-colors duration-fast hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50";
  return (
    <Card className="flex h-full flex-col overflow-hidden transition-transform duration-fast hover:-translate-y-0.5">
      <div aria-hidden className={cn("h-1.5", HOUSE_BG[house.colorToken])} />
      <div className="flex flex-1 flex-col gap-3 p-card">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-fg">{house.name}</h2>
            {house.motto && <p className="text-sm text-fg-muted">{house.motto}</p>}
          </div>
          {canManage && (
            <Button size="sm" variant="ghost" onClick={onEdit} aria-label={`Edit ${house.name}`}>
              <Pencil aria-hidden /> Edit
            </Button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={figure} onClick={onMembers} disabled={!showMembers}>
            <span className="flex items-center gap-1.5 text-xs text-fg-muted">
              <Users className="h-3.5 w-3.5" aria-hidden /> Members
            </span>
            <span className="block text-xl font-semibold tabular text-fg">{showMembers ? format.number(house.members) : "—"}</span>
            {showMembers && (
              <span className="block text-xs text-fg-muted">
                {format.number(house.boys)} boys · {format.number(house.girls)} girls
              </span>
            )}
          </button>
          <button type="button" className={figure} onClick={onPoints}>
            <span className="flex items-center gap-1.5 text-xs text-fg-muted">
              <Star className="h-3.5 w-3.5" aria-hidden /> Points
            </span>
            <span className="block text-xl font-semibold tabular text-fg">{format.number(house.points)}</span>
          </button>
        </div>
        <dl className="mt-auto space-y-2 text-sm">
          <div>
            <dt className="text-xs text-fg-muted">House masters</dt>
            <dd className="text-fg">{house.masters.length ? house.masters.map((m) => m.name).join(", ") : <span className="text-warning">Not assigned</span>}</dd>
          </div>
          <div>
            <dt className="text-xs text-fg-muted">Captain and vice-captain</dt>
            <dd className="flex items-center gap-2 text-fg">
              {leaders.length ? (
                <>
                  <AvatarGroup items={leaders.map((p) => ({ id: p.id, name: p.name, imageUrl: p.photoUrl ?? undefined }))} maxVisible={4} size="sm" />
                  <span className="min-w-0">
                    {leaders.map((p, i) => (
                      <span key={p.id}>
                        {i > 0 && ", "}
                        <Link to={`/students/${p.id}`} className="hover:text-primary">
                          {p.name}
                        </Link>
                      </span>
                    ))}
                  </span>
                </>
              ) : (
                <span className="text-fg-muted">Not chosen</span>
              )}
            </dd>
          </div>
        </dl>
      </div>
    </Card>
  );
}

export function HouseLeaderboard({ houses, onOpen }: { houses: { id: string; name: string; colorToken: HouseView["colorToken"]; points: number }[]; onOpen?: (houseId: string) => void }) {
  const format = useFormat();
  const ranked = [...houses].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  const top = Math.max(1, ...ranked.map((h) => h.points));
  const rank = (points: number) => ranked.findIndex((h) => h.points === points) + 1;
  return (
    <ol className="space-y-2" aria-label="House standings" aria-live="polite">
      {ranked.map((h) => (
        <motion.li key={h.id} layout="position" transition={{ duration: DURATION.slow, ease: EASE_OUT }}>
          <button type="button" onClick={() => onOpen?.(h.id)} className="flex w-full items-center gap-3 rounded-control px-1 py-1 text-left hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50">
            <span className="w-6 text-right text-sm font-semibold tabular text-fg-muted">{format.number(rank(h.points))}</span>
            <span className="w-32 shrink-0 truncate text-sm font-medium text-fg sm:w-40">{h.name}</span>
            <span aria-hidden className="h-3 flex-1 overflow-hidden rounded-pill bg-surface-muted">
              <motion.span className={cn("block h-full w-full origin-left rounded-pill", HOUSE_BG[h.colorToken])} initial={{ scaleX: 0 }} animate={{ scaleX: Math.max(0, h.points) / top }} transition={{ duration: DURATION.slow, ease: EASE_OUT }} />
            </span>
            <span className="w-14 text-right text-sm font-semibold tabular text-fg">
              {format.number(h.points)}
              <span className="sr-only"> points</span>
            </span>
          </button>
        </motion.li>
      ))}
    </ol>
  );
}
