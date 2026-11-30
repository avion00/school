import { PremiumSkeleton } from "@/components/ui/PremiumSkeleton";

/** Shown in the content area while a page's code chunk downloads. */
export function PageLoading() {
  return (
    <div aria-busy="true" aria-label="Loading page" className="space-y-4">
      <PremiumSkeleton className="h-8 w-56 rounded-lg" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <PremiumSkeleton key={i} className="h-24 rounded-2xl" />)}
      </div>
      <PremiumSkeleton className="h-80 w-full rounded-2xl" />
    </div>
  );
}
