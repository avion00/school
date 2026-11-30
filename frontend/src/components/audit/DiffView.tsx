import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";

import { useFormat } from "@/hooks/useFormat";
import { fadeUp, staggerContainer } from "@/lib/motion";
import type { AuditFieldChange } from "@/types/access";

/** Before → after, one field per row. Colour is backed by the words "Before" and "After". */
export function DiffView({ changes }: { changes: AuditFieldChange[] }) {
  const format = useFormat();
  // Stored dates are shown in the school's calendar.
  const shown = (value: string | null) => (value === null ? "—" : /^\d{4}-\d{2}-\d{2}$/.test(value) ? format.date(value) : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) ? format.dateTime(value) : value);

  if (!changes.length) return <p className="text-sm text-fg-muted">This action didn't change any values.</p>;
  return (
    <motion.dl variants={staggerContainer} initial="hidden" animate="show" className="space-y-3">
      {changes.map((c) => (
        <motion.div key={`${c.field}:${c.label}`} variants={fadeUp}>
          <dt className="text-xs font-medium text-fg-muted">{c.label}</dt>
          <dd className="mt-1 grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
            <span className="rounded-control bg-danger-soft px-3 py-2 text-sm text-fg">
              <span className="block text-2xs font-semibold uppercase tracking-wider text-danger">Before</span>
              <span className="break-words">{shown(c.before)}</span>
            </span>
            <ArrowRight aria-hidden className="h-4 w-4 justify-self-center text-fg-muted max-sm:rotate-90" />
            <span className="rounded-control bg-success-soft px-3 py-2 text-sm text-fg">
              <span className="block text-2xs font-semibold uppercase tracking-wider text-success">After</span>
              <span className="break-words">{shown(c.after)}</span>
            </span>
          </dd>
        </motion.div>
      ))}
    </motion.dl>
  );
}
