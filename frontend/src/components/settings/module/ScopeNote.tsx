import type { ReactNode } from "react";
import { ArrowRight, School, UserRound } from "lucide-react";
import { Link } from "react-router-dom";

/**
 * Says whose settings a section changes — the school's defaults or only yours —
 * with a way to the other one. Several choices (theme, language) exist at both.
 */
export function ScopeNote({ scope, links, children }: { scope: "school" | "personal"; links: { to: string; label: string }[]; children: ReactNode }) {
  const Icon = scope === "school" ? School : UserRound;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-primary/20 bg-primary-soft px-card py-3">
      <p className="flex min-w-0 grow basis-[16rem] items-center gap-3 text-sm text-fg">
        <Icon aria-hidden className="h-5 w-5 shrink-0 text-primary" />
        <span>
          <span className="font-semibold">{scope === "school" ? "School default. " : "Just for you. "}</span>
          {children}
        </span>
      </p>
      {links.length > 0 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {links.map((link) => (
            <li key={link.to}>
              <Link to={link.to} className="inline-flex items-center gap-1 rounded-control text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                {link.label}
                <ArrowRight aria-hidden className="h-3.5 w-3.5" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
