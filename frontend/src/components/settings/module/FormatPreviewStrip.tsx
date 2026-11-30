import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, Clock, Hash, Wallet } from "lucide-react";

import { InfoItem } from "@/components/ui/InfoItem";
import { createFormatter, type FormatConfig } from "@/lib/format";
import { fastTransition } from "@/lib/motion";

/** A value that rolls to its new text. */
function Rolling({ value }: { value: string }) {
  return (
    <span className="relative block overflow-hidden">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={value} initial={{ y: "100%", opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: "-100%", opacity: 0 }} transition={fastTransition} className="block text-base font-semibold text-fg tabular">
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * Today's date, a time, an amount and a count in the formats being chosen,
 * updating as the choices change (before they are saved).
 */
export function FormatPreviewStrip({ config, now = new Date() }: { config: FormatConfig; now?: Date }) {
  const format = createFormatter(config);
  const items = [
    { id: "date", label: "Today", icon: CalendarDays, value: format.date(now) },
    { id: "time", label: "Time", icon: Clock, value: format.time("14:30") },
    { id: "money", label: "Amount", icon: Wallet, value: format.money(48_500_000) },
    { id: "number", label: "Count", icon: Hash, value: format.number(1245) },
  ];
  return (
    <div role="status" aria-label="Preview of the chosen formats" className="grid gap-3 rounded-card border border-primary/25 bg-primary-soft p-card sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => (
        <InfoItem key={item.id} icon={item.icon} label={item.label} value={<Rolling value={item.value} />} wrap />
      ))}
    </div>
  );
}
