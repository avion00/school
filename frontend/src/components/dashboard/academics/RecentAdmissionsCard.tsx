import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ChevronDown, MapPin, UserPlus, Users } from "lucide-react";
import { Link } from "react-router-dom";

import { ADMISSION_STATUS, ADMISSION_TAG } from "@/components/dashboard/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { PersonAvatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Divider } from "@/components/ui/Divider";
import { IconButton } from "@/components/ui/icon-button";
import { ListSkeleton } from "@/components/ui/ListItem";
import { StatusChip } from "@/components/ui/StatusChip";
import { useRecentAdmissions } from "@/hooks/dashboard/useDashboard";
import { timeAgo } from "@/lib/format";
import { fastTransition } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { Admission } from "@/types/dashboard";

/** Latest admissions; each row expands to show tags, location and notes. */
export function RecentAdmissionsCard() {
  const query = useRecentAdmissions();
  const [openId, setOpenId] = useState<string | null | undefined>(undefined);
  return (
    <Card
      title="Recent Admissions"
      icon={Users}
      iconStyle="tile"
      className="h-full"
      actions={
        <Link to="/students/list?tab=new" className="inline-flex items-center gap-1.5 rounded-pill px-2 py-1 text-body font-medium text-primary hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
          View all
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      }
    >
      <AsyncContent query={query} compact skeleton={<ListSkeleton rows={3} />} empty={{ title: "No admissions yet", icon: UserPlus }}>
        {(rows) => {
          // First row starts expanded, as in the design.
          const expanded = openId === undefined ? rows[0]?.id : openId;
          return (
            <ul className="space-y-1">
              {rows.map((a) => (
                <AdmissionRow key={a.id} admission={a} open={expanded === a.id} onToggle={() => setOpenId(expanded === a.id ? null : a.id)} />
              ))}
            </ul>
          );
        }}
      </AsyncContent>
    </Card>
  );
}

function AdmissionRow({ admission: a, open, onToggle }: { admission: Admission; open: boolean; onToggle: () => void }) {
  const status = ADMISSION_STATUS[a.status];
  const panelId = `admission-${a.id}`;
  return (
    <li className={cn("rounded-tile transition-colors duration-normal ease-out", open ? "bg-primary-soft/60" : "hover:bg-surface-muted")}>
      <div className="flex items-center gap-3 px-3 py-2.5">
        <PersonAvatar name={a.name} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-fg">{a.name}</p>
          <p className="truncate text-xs text-fg-muted">
            {a.className} · Section {a.section}
          </p>
        </div>
        <StatusChip tone={status.tone} appearance="solid" size="md">
          {status.label}
        </StatusChip>
        <IconButton
          icon={ChevronDown}
          label={open ? `Hide details for ${a.name}` : `Show details for ${a.name}`}
          variant="outline"
          size="sm"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
          className={cn("[&_svg]:transition-transform [&_svg]:duration-normal", open && "[&_svg]:rotate-180")}
        />
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={panelId}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={fastTransition}
            className="space-y-2 px-3 pb-3"
          >
            <div className="flex flex-wrap items-center gap-2">
              {a.tags.map((tag, i) => (
                <span key={tag} className="flex items-center gap-2">
                  {i > 0 && <Divider orientation="vertical" className="h-5" />}
                  <StatusChip tone="brand" appearance="outline">
                    {ADMISSION_TAG[tag]}
                  </StatusChip>
                </span>
              ))}
              <span className="ml-auto flex items-center gap-1 text-xs text-fg-muted">
                <MapPin className="h-3.5 w-3.5" aria-hidden />
                {a.location} · {timeAgo(a.appliedAt, { short: true })}
              </span>
            </div>
            {a.note && <p className="text-body text-fg">{a.note}</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}
