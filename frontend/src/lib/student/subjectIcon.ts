/** An icon per subject for the student app (chips, list rows). Unknown subjects get a book. */
import { BookOpen, BookText, Calculator, Dumbbell, FlaskConical, Globe2, Languages, Monitor, Palette, type LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  math: Calculator,
  science: FlaskConical,
  english: BookOpen,
  nepali: Languages,
  social: Globe2,
  computer: Monitor,
  hpe: Dumbbell,
  art: Palette,
};

export const subjectIcon = (subjectId: string): LucideIcon => ICONS[subjectId] ?? BookText;
