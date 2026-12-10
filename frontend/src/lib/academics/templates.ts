/**
 * Starter curriculum templates. They are copied into a school, never
 * referenced, and say so on screen: verify them against the official curriculum.
 */
import type { LevelGroup } from "@/types/academics";

export const TEMPLATE_NOTE = "Starter template — please verify with the official curriculum.";

export interface TemplateEntry {
  subjectId: string;
  periodsPerWeek: number;
  theoryFM: number;
  practicalFM: number;
  creditHours?: number;
  /** Part of the optional group. */
  optional?: boolean;
}

export interface CurriculumTemplate {
  id: string;
  label: string;
  levelGroup: LevelGroup;
  stream?: "Science" | "Management";
  entries: TemplateEntry[];
}

const e = (subjectId: string, periodsPerWeek: number, theoryFM: number, practicalFM = 0, extra: Partial<TemplateEntry> = {}): TemplateEntry => ({ subjectId, periodsPerWeek, theoryFM, practicalFM, ...extra });

const core = (theory: number, practical: number): TemplateEntry[] => [
  e("english", 6, theory, practical), e("nepali", 5, theory, practical), e("math", 6, theory + practical), e("science", 6, theory, practical), e("social", 5, theory, practical),
];

export const CURRICULUM_TEMPLATES: CurriculumTemplate[] = [
  { id: "pre-primary", label: "Pre-primary", levelGroup: "pre-primary", entries: [e("english", 6, 50), e("nepali", 6, 50), e("math", 6, 50), e("moral", 4, 0), e("hpe", 4, 0)] },
  { id: "basic-lower", label: "Classes 1–5", levelGroup: "basic-lower", entries: [...core(50, 25), e("computer", 4, 50, 50), e("hpe", 4, 0)] },
  { id: "basic-upper", label: "Classes 6–8", levelGroup: "basic-upper", entries: [...core(75, 25), e("computer", 4, 50, 50), e("hpe", 4, 0)] },
  { id: "secondary", label: "Classes 9–10", levelGroup: "secondary", entries: [...core(75, 25), e("computer", 4, 50, 50, { optional: true }), e("optmath", 4, 100, 0, { optional: true }), e("hpe", 4, 0)] },
  {
    id: "science-stream", label: "Class 11–12 Science", levelGroup: "higher-secondary", stream: "Science",
    entries: [e("english", 5, 75, 25, { creditHours: 4 }), e("nepali", 4, 75, 25, { creditHours: 3 }), e("math", 7, 75, 25, { creditHours: 5 }), e("physics", 7, 75, 25, { creditHours: 5 }), e("chemistry", 7, 75, 25, { creditHours: 5 }), e("biology", 6, 75, 25, { creditHours: 5 })],
  },
  {
    id: "management-stream", label: "Class 11–12 Management", levelGroup: "higher-secondary", stream: "Management",
    entries: [e("english", 5, 75, 25, { creditHours: 4 }), e("nepali", 4, 75, 25, { creditHours: 3 }), e("social", 4, 75, 25, { creditHours: 4 }), e("accounting", 8, 75, 25, { creditHours: 5 }), e("economics", 7, 75, 25, { creditHours: 5 }), e("business", 7, 75, 25, { creditHours: 5 })],
  },
];

export const passMarks = (fullMarks: number) => Math.ceil(fullMarks * 0.35);

export const templateFor = (levelGroup: LevelGroup, stream?: string | null) =>
  CURRICULUM_TEMPLATES.find((t) => t.levelGroup === levelGroup && (!t.stream || t.stream === stream)) ?? CURRICULUM_TEMPLATES.find((t) => t.levelGroup === levelGroup);
