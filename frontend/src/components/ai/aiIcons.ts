import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Bell,
  CalendarClock,
  Clock,
  Lightbulb,
  TrendingDown,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";

import type { AIInsightIcon } from "@/types/ai";

/** Icon for each AI insight kind (services return a key, the UI picks the glyph). */
export const AI_ICON: Record<AIInsightIcon, LucideIcon> = {
  swap: ArrowLeftRight,
  calendar: CalendarClock,
  chart: BarChart3,
  alert: AlertTriangle,
  trophy: Trophy,
  lightbulb: Lightbulb,
  users: Users,
  clock: Clock,
  bell: Bell,
  trend: TrendingDown,
};
