import type { ChipTone } from "@/components/ui/StatusChip";
import type { SubjectType } from "@/types/academics";

export const SUBJECT_TYPE: Record<SubjectType, { label: string; tone: ChipTone }> = {
  compulsory: { label: "Compulsory", tone: "brand" },
  optional: { label: "Optional", tone: "info" },
  "extra-curricular": { label: "Extra-curricular", tone: "violet" },
  "non-graded": { label: "Non-graded", tone: "neutral" },
};

/** Photo per subject, matched on name or code; anything else gets a book stack. Photos: Unsplash. */
const PHOTOS: [RegExp, string][] = [
  [/opt.*math|optm|geometry/i, "optmath"],
  [/math/i, "math"],
  [/physic|phy\b/i, "physics"],
  [/chemi|chem\b/i, "chemistry"],
  [/biolog|bio\b/i, "biology"],
  [/scien|sci\b/i, "science"],
  [/english|eng\b/i, "english"],
  [/nepal|nep\b/i, "nepali"],
  [/social|history|geograph|soc\b/i, "social"],
  [/comput|ict|coding|comp\b/i, "computer"],
  [/health|physical|sport|hpe\b/i, "health"],
  [/account|acc\b/i, "accounting"],
  [/econom|eco\b/i, "economics"],
  [/business|commerce|bus\b/i, "business"],
  [/music|dance/i, "music"],
  [/art|moral|craft|drawing|mor\b/i, "arts"],
];

export function subjectPhoto(subject: { name: string; code: string }): string {
  const text = `${subject.name} ${subject.code}`;
  return `/subjects/${PHOTOS.find(([re]) => re.test(text))?.[1] ?? "books"}.jpg`;
}
