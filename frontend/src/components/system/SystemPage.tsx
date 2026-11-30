/**
 * The shared layout of every "something else happened" page: one large rounded
 * card with a wave header holding the icon, a plain title, one sentence, the
 * next steps and a small reference code. Inside the app shell when signed in,
 * on its own when signed out (`standalone`).
 */
import type { ReactNode } from "react";
import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";

import { Card } from "@/components/ui/card";
import { PatternBackground } from "@/components/ui/PatternBackground";
import { useBranding } from "@/hooks/useBranding";
import { fadeUp } from "@/lib/motion";
import { cn } from "@/lib/utils";

export function SystemPage({
  icon: Icon,
  badge,
  title,
  description,
  actions,
  children,
  reference,
  standalone,
  alert,
}: {
  icon: LucideIcon;
  /** Short figure or word on the header ("404"). */
  badge?: string;
  title: string;
  description: ReactNode;
  /** Primary action first. */
  actions?: ReactNode;
  /** Extra content under the actions (a form, recently visited pages). */
  children?: ReactNode;
  reference?: string;
  standalone?: boolean;
  /** Announce it as it appears (errors, lost connection). */
  alert?: boolean;
}) {
  const school = useBranding();
  const card = (
    <motion.div variants={fadeUp} initial="hidden" animate="show" className="w-full max-w-xl">
      <Card className="overflow-hidden" role={alert ? "alert" : undefined}>
        <div className="relative flex items-center justify-between gap-4 overflow-hidden bg-gradient-to-br from-primary-dark via-primary to-primary-mid px-6 py-6 text-primary-foreground sm:px-8">
          <PatternBackground variant="waves" />
          <span className="relative flex h-14 w-14 items-center justify-center rounded-tile bg-surface text-primary shadow-card">
            <Icon aria-hidden className="h-7 w-7" />
          </span>
          {badge && (
            <span aria-hidden className="relative text-display font-semibold tracking-tight">
              {badge}
            </span>
          )}
        </div>
        <div className="px-6 py-6 text-center sm:px-8">
          <h1 className="text-2xl font-semibold tracking-tight text-fg">{title}</h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-fg-muted">{description}</p>
          {actions && <div className="mt-5 flex flex-wrap justify-center gap-3">{actions}</div>}
          {children && <div className="mt-6 border-t border-border pt-5 text-left">{children}</div>}
          {reference && <p className="mt-5 font-mono text-2xs text-fg-muted">Reference: {reference}</p>}
        </div>
      </Card>
    </motion.div>
  );
  if (!standalone) return <div className={cn("grid place-items-center py-6 sm:py-10")}>{card}</div>;
  return (
    <main className="grid min-h-screen place-items-center gap-6 bg-shell p-4 sm:p-8">
      <div className="flex w-full flex-col items-center gap-5">
        <p className="flex items-center gap-2 text-title font-semibold text-fg">
          {school.logo && <img src={school.logo} alt="" className="h-9 w-auto object-contain" />}
          {school.name}
        </p>
        {card}
      </div>
    </main>
  );
}
