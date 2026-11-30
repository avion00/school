import { PersonAvatar } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { StarRating } from "@/components/ui/StarRating";
import { cn } from "@/lib/utils";

/** One piece of feedback: avatar, stars, quote and who said it. */
export function FeedbackCard({
  author,
  role,
  rating,
  text,
  seed,
  photoUrl,
  className,
}: {
  author: string;
  /** "Student, Class 8A" */
  role: string;
  rating: number;
  text: string;
  /** Avatar seed when there is no photo (keeps the same face per person). */
  seed?: string;
  photoUrl?: string | null;
  className?: string;
}) {
  return (
    <figure className={cn("flex h-full gap-3 rounded-tile border border-border/60 bg-surface p-4", className)}>
      <PersonAvatar name={author} src={photoUrl} seed={seed} size="md" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <StarRating value={rating} />
        <blockquote className="text-sm text-fg">“{text}”</blockquote>
        <figcaption className="text-xs text-fg-muted">— {role}</figcaption>
      </div>
    </figure>
  );
}

export function FeedbackCardSkeleton() {
  return (
    <div className="flex gap-3 rounded-tile border border-border/60 p-4" aria-hidden>
      <Skeleton className="h-11 w-11 shrink-0 rounded-pill" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-3 w-20 rounded-pill" />
        <Skeleton className="h-3 w-full rounded-pill" />
        <Skeleton className="h-3 w-24 rounded-pill" />
      </div>
    </div>
  );
}
