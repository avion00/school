import { AnimatePresence, motion } from "framer-motion";
import { ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";

import { useLastIntegrityCheck } from "@/hooks/audit/useAudit";
import { useFormat } from "@/hooks/useFormat";
import { popIn } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** The result of the last integrity check: an icon and words, never colour alone. */
export function IntegrityBadge({ className }: { className?: string }) {
  const last = useLastIntegrityCheck();
  const format = useFormat();
  const Icon = !last ? ShieldQuestion : last.check.ok ? ShieldCheck : ShieldAlert;
  const text = !last ? "Not checked yet" : last.check.ok ? `Verified · ${format.time(last.at)}` : `Broken at entry ${last.check.index + 1}`;
  const tone = !last ? "bg-surface-muted text-fg-muted" : last.check.ok ? "bg-success-soft text-success" : "bg-danger-soft text-danger";
  return (
    <span role="status" className={cn("inline-flex", className)}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={text} variants={popIn} initial="hidden" animate="show" exit="exit" className={cn("inline-flex h-10 items-center gap-2 rounded-pill px-4 text-sm font-medium", tone)}>
          <Icon aria-hidden className="h-4 w-4" />
          {text}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
