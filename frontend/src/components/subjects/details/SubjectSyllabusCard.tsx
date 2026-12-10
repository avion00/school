import { BookOpen, CheckCircle2, Circle, Clock } from "lucide-react";
import { PremiumEmptyState } from "@/components/ui/PremiumEmptyState";
import { DetailCard } from "@/components/ui/DetailCard";
import type { SyllabusUnit, SyllabusStatus } from "@/api/types/subjects";

const STATUS_CFG: Record<SyllabusStatus, { cls: string; icon: typeof CheckCircle2; label: string }> = {
  "Completed":   { cls: "text-emerald-600 dark:text-emerald-400", icon: CheckCircle2, label: "Completed"   },
  "In Progress": { cls: "text-amber-600 dark:text-amber-400",     icon: Clock,        label: "In Progress" },
  "Not Started": { cls: "text-muted-foreground",                  icon: Circle,       label: "Not Started" },
};

const STATUS_BAR: Record<SyllabusStatus, string> = {
  "Completed":   "bg-emerald-500",
  "In Progress": "bg-amber-500",
  "Not Started": "bg-muted",
};

export function SubjectSyllabusCard({ syllabusUnits }: { syllabusUnits: SyllabusUnit[] }) {
  if (syllabusUnits.length === 0) {
    return (
      <DetailCard icon={BookOpen} title="Syllabus Progress">
        <PremiumEmptyState title="No syllabus units yet." className="py-6" />
      </DetailCard>
    );
  }
  const total     = syllabusUnits.reduce((a, u) => a + u.estimatedPeriods, 0);
  const completed = syllabusUnits.filter((u) => u.status === "Completed").reduce((a, u) => a + u.estimatedPeriods, 0);
  const inProg    = syllabusUnits.filter((u) => u.status === "In Progress").reduce((a, u) => a + u.estimatedPeriods, 0);
  const pct       = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <DetailCard
      icon={BookOpen}
      title="Syllabus Progress"
      action={<span className="text-[0.6875rem] text-muted-foreground">{syllabusUnits.length} units · {total} periods</span>}
    >
      {/* overall bar */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-[0.6875rem]">
          <span className="text-muted-foreground">Overall Completion</span>
          <span className="font-semibold text-foreground">{pct}% ({completed}/{total} periods)</span>
        </div>
        <div className="h-2 rounded-full bg-muted">
          <div className="h-2 rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
        <div className="flex gap-4 text-[0.625rem] text-muted-foreground">
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500 inline-block" />Completed ({completed})</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500 inline-block" />In Progress ({inProg})</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-muted inline-block border border-border/60" />Not Started ({total - completed - inProg})</span>
        </div>
      </div>

      <div className="h-px bg-border/60" />

      {/* unit list */}
      <div className="space-y-3">
        {syllabusUnits.map((unit) => {
          const cfg = STATUS_CFG[unit.status];
          const Icon = cfg.icon;
          const unitPct = total > 0 ? Math.round((unit.estimatedPeriods / total) * 100) : 0;
          return (
            <div key={unit.id} className="space-y-1.5">
              <div className="flex items-start gap-2.5">
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${cfg.cls}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[0.78125rem] font-medium text-foreground">
                      Unit {unit.unitNo}: {unit.title}
                    </p>
                    <span className={`shrink-0 text-[0.625rem] font-semibold ${cfg.cls}`}>{cfg.label}</span>
                  </div>
                  <p className="text-[0.6875rem] text-muted-foreground mt-0.5">
                    {unit.topics.join(" · ")}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1 flex-1 rounded-full bg-muted">
                      <div className={`h-1 rounded-full ${STATUS_BAR[unit.status]}`} style={{ width: `${unitPct}%` }} />
                    </div>
                    <span className="text-[0.625rem] text-muted-foreground shrink-0">{unit.estimatedPeriods} periods</span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </DetailCard>
  );
}
