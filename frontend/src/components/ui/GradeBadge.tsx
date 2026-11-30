import { cn } from "@/lib/utils";

/** Letter grade in a small square badge: A+/A green, B+/B amber, anything lower red. */
export function GradeBadge({ grade, className }: { grade: string; className?: string }) {
  const tone = grade.startsWith("A") ? "bg-success-soft text-success" : grade.startsWith("B") ? "bg-warning-soft text-warning" : "bg-danger-soft text-danger";
  return (
    <span className={cn("inline-flex h-7 min-w-7 items-center justify-center rounded-control px-1.5 text-sm font-bold", tone, className)} aria-label={`Grade ${grade}`}>
      {grade}
    </span>
  );
}
