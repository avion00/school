/** Reports Library pieces: the report card, favorites and the certificates shortcut. */
import { Link } from "react-router-dom";
import { ArrowRight, Clock, FileSpreadsheet, FileText, Printer, Star, FileBadge, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconTile } from "@/components/ui/IconTile";
import { Skeleton } from "@/components/ui/skeleton";
import { reportPath } from "@/lib/reports/filters";
import { cn } from "@/lib/utils";
import type { FilterValues, LibraryReport } from "@/types/reports";

import { AREA, CERTIFICATE_TILES, lastRun, REPORT_ICON } from "./meta";

const FORMAT_CHIPS: { action: "print" | "pdf" | "excel"; label: string; icon: LucideIcon; className: string }[] = [
  { action: "print", label: "Print", icon: Printer, className: "text-fg-muted" },
  { action: "pdf", label: "PDF", icon: FileText, className: "text-danger" },
  { action: "excel", label: "Excel", icon: FileSpreadsheet, className: "text-success" },
];

export function ReportCardTile({ report, filters, onToggleFavorite }: { report: LibraryReport; filters: FilterValues; onToggleFavorite: (id: string) => void }) {
  // Only the choices this report has.
  const keys = new Set(report.filters.map((f) => f.key));
  const applied = Object.fromEntries(Object.entries(filters).filter(([k]) => keys.has(k)));
  const to = reportPath(report.id, applied);
  return (
    <Card as="article" interactive className="flex h-full flex-col gap-3 p-card">
      <div className="flex items-start gap-3">
        <IconTile icon={REPORT_ICON[report.icon]} className={AREA[report.area].tile} />
        <h3 className="min-w-0 flex-1 pt-1 text-base font-semibold leading-snug text-fg">{report.name}</h3>
        <span className={cn("rounded-pill px-2.5 py-0.5 text-2xs font-medium", AREA[report.area].tile)}>{AREA[report.area].label}</span>
      </div>
      <p className="text-sm text-fg-muted">{report.description}</p>
      <ul className="flex flex-wrap gap-2" aria-label={`Get ${report.name} as`}>
        {FORMAT_CHIPS.map((f) => (
          <li key={f.action}>
            <Link
              to={reportPath(report.id, { ...applied, do: f.action })}
              aria-label={`${report.name}: ${f.label}`}
              className="flex items-center gap-1.5 rounded-pill border border-border bg-surface px-3 py-1 text-xs font-medium text-fg transition-transform duration-fast hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 active:scale-[0.97]"
            >
              <f.icon className={cn("h-3.5 w-3.5", f.className)} aria-hidden />
              {f.label}
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-auto flex items-center gap-2 pt-1">
        <p className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-fg-muted">
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="truncate">{lastRun(report.lastRunAt)}</span>
        </p>
        <Button asChild size="sm" shape="pill">
          <Link to={to} aria-label={`Run ${report.name}`}>
            Run
          </Link>
        </Button>
        <FavoriteButton report={report} onToggle={onToggleFavorite} />
      </div>
    </Card>
  );
}

function FavoriteButton({ report, onToggle }: { report: LibraryReport; onToggle: (id: string) => void }) {
  return (
    <button
      type="button"
      aria-pressed={report.favorite}
      aria-label={report.favorite ? `Remove ${report.name} from favorites` : `Add ${report.name} to favorites`}
      onClick={() => onToggle(report.id)}
      className="rounded-pill p-1.5 text-fg-muted transition-transform duration-fast hover:text-accent-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 active:scale-90"
    >
      <Star className={cn("h-5 w-5", report.favorite && "fill-accent-gold text-accent-gold")} aria-hidden />
    </button>
  );
}

export function ReportCardSkeleton() {
  return (
    <Card className="space-y-3 p-card" aria-hidden>
      <div className="flex items-center gap-3">
        <Skeleton className="h-10 w-10 rounded-tile" />
        <Skeleton className="h-5 w-36 rounded-pill" />
      </div>
      <Skeleton className="h-4 w-full rounded-pill" />
      <Skeleton className="h-6 w-44 rounded-pill" />
      <Skeleton className="h-9 w-full rounded-pill" />
    </Card>
  );
}

export function FavoritesCard({ reports, onToggleFavorite }: { reports: LibraryReport[]; onToggleFavorite: (id: string) => void }) {
  return (
    <Card title="Favorites" icon={Star} iconStyle="tile">
      {reports.length ? (
        <ul className="divide-y divide-border">
          {reports.map((r) => (
            <li key={r.id} className="flex items-center gap-2 py-2">
              <FavoriteButton report={r} onToggle={onToggleFavorite} />
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{r.name}</span>
              <Button asChild variant="outline-primary" size="sm" shape="pill">
                <Link to={reportPath(r.id)} aria-label={`Run ${r.name}`}>
                  Run
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState compact icon={Star} title="No favorites yet" description="Choose the star on a report to keep it here." />
      )}
    </Card>
  );
}

export function CertificatesShortcut() {
  return (
    <Card
      title="Certificates & Letters"
      icon={FileBadge}
      iconStyle="tile"
      actions={
        <Button asChild variant="ghost" size="sm" shape="pill">
          <Link to="/reports/certificates">
            Open <ArrowRight aria-hidden />
          </Link>
        </Button>
      }
    >
      <ul className="grid grid-cols-2 gap-2 2xl:grid-cols-4">
        {CERTIFICATE_TILES.slice(0, 4).map((c) => (
          <li key={c.type}>
            <Link
              to={`/reports/certificates?type=${c.type}`}
              className="flex h-full flex-col items-center gap-2 rounded-tile border border-border/60 p-3 text-center text-xs font-medium text-fg transition-transform duration-fast hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 active:scale-[0.98]"
            >
              <IconTile icon={c.icon} />
              {c.label}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
