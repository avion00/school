/** Display maps for Reports: icons, area colours, occasions and cell formats. */
import {
  Award, BadgeCheck, Banknote, BarChart3, BookOpen, Briefcase, Cake, CalendarCheck, CalendarDays, Clock, FileText, GraduationCap, Landmark, List,
  Handshake, Heart, Mail, Medal, ScrollText, ShieldCheck, Star, Trophy, Users, Wallet, Zap, type LucideIcon,
} from "lucide-react";

import { formatCount, formatDate, formatDateTime, formatMoney, formatNumber, formatPercent, formatTime } from "@/lib/format";
import type { CertificateType, ColumnType, ReportArea, ReportCell, ReportFormat, ReportIcon, ReportOccasion } from "@/types/reports";

export const REPORT_ICON: Record<ReportIcon, LucideIcon> = {
  ledger: BookOpen,
  trophy: Trophy,
  chart: BarChart3,
  star: Star,
  people: Users,
  money: Banknote,
  calendar: CalendarDays,
  clock: Clock,
  list: List,
  file: FileText,
  shield: ShieldCheck,
  cap: GraduationCap,
  cake: Cake,
  wallet: Wallet,
};

/** Area colours come from the theme (`--color-area-*`). */
export const AREA: Record<ReportArea, { label: string; tile: string }> = {
  students: { label: "Students", tile: "bg-area-students-soft text-area-students" },
  attendance: { label: "Attendance", tile: "bg-area-attendance-soft text-area-attendance" },
  exams: { label: "Exams", tile: "bg-area-exams-soft text-area-exams" },
  fees: { label: "Fees", tile: "bg-area-fees-soft text-area-fees" },
  staff: { label: "Staff", tile: "bg-area-staff-soft text-area-staff" },
  official: { label: "Official", tile: "bg-area-official-soft text-area-official" },
};

export const OCCASIONS: { value: ReportOccasion; label: string; icon: LucideIcon }[] = [
  { value: "daily", label: "Daily", icon: CalendarCheck },
  { value: "monthly", label: "Monthly", icon: CalendarDays },
  { value: "term-end", label: "Term-end", icon: Trophy },
  { value: "year-end", label: "Year-end", icon: Award },
  { value: "official", label: "Official & Government", icon: Landmark },
  { value: "anytime", label: "Anytime", icon: Zap },
];

/** The documents the school issues, in the order they are offered. */
export const CERTIFICATE_TILES: { type: CertificateType; label: string; icon: LucideIcon }[] = [
  { type: "transfer", label: "Transfer Certificate", icon: FileText },
  { type: "character", label: "Character Certificate", icon: Award },
  { type: "bonafide", label: "Bonafide Letter", icon: Mail },
  { type: "fee-clearance", label: "Fee Clearance", icon: BadgeCheck },
  { type: "experience", label: "Staff Experience Letter", icon: Briefcase },
];

/** Icons a letter template can carry (key stored on the template). */
export const LETTER_ICONS: Record<string, LucideIcon> = {
  "file-text": FileText,
  award: Award,
  mail: Mail,
  "badge-check": BadgeCheck,
  briefcase: Briefcase,
  star: Star,
  trophy: Trophy,
  medal: Medal,
  handshake: Handshake,
  "shield-check": ShieldCheck,
  scroll: ScrollText,
  wallet: Wallet,
  "graduation-cap": GraduationCap,
  heart: Heart,
};

export const letterIcon = (key: string | undefined): LucideIcon => (key && LETTER_ICONS[key]) || FileText;

export const FORMAT_LABEL: Record<ReportFormat, string> = { pdf: "PDF", excel: "Excel", csv: "CSV" };

export const formatDay = (iso: string) => formatDate(iso, { fallback: iso });

export const formatStamp = (iso: string) => formatDateTime(iso);

/** "Last run: today 9:02 AM" · "Last run 2 days ago" · "Not run yet" */
export function lastRun(iso: string | null, now = new Date()): string {
  if (!iso) return "Not run yet";
  const then = new Date(iso);
  const days = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime()) / 86_400_000);
  if (days <= 0) return `Last run today ${formatTime(then)}`;
  if (days === 1) return "Last run yesterday";
  return days < 60 ? `Last run ${days} days ago` : `Last run ${formatDay(iso)}`;
}

export function formatValue(value: number, unit: "percent" | "number" | "money", compact = false): string {
  if (unit === "money") return formatMoney(value, { compact, symbol: !compact });
  if (unit === "percent") return formatPercent(value, compact ? 0 : 1);
  return formatCount(value);
}

export function formatCell(value: ReportCell | undefined, type: ColumnType): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string") return type === "date" ? formatDay(value) : value;
  if (type === "money") return formatMoney(value);
  if (type === "percent") return formatPercent(value);
  if (type === "decimal") return formatNumber(value, { decimals: 2 });
  return String(value);
}

export const isNumericColumn = (type: ColumnType) => type === "number" || type === "money" || type === "percent" || type === "decimal";
