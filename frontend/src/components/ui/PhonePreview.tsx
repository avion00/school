import type { ReactNode } from "react";

import { useFeature } from "@/hooks/useFeature";
import { cn } from "@/lib/utils";
import type { FeatureFlag } from "@/types/settings";

/**
 * A phone-shaped frame for "what parents / students will see" previews
 * (routine, results, report cards). Built from theme tokens; content scrolls.
 */
export function PhonePreview({ title, children, label, cropped, feature, className }: { title?: ReactNode; children: ReactNode; label: string; /** Only the top of the phone (the bottom runs off the card). */ cropped?: boolean; /** The app feature shown: a note replaces the content while it is switched off. */ feature?: FeatureFlag; className?: string }) {
  const on = useFeature(feature ?? "parent.attendance") || !feature;
  return (
    <figure aria-label={label} className={cn("mx-auto w-full rounded-[2rem] border-[6px] border-fg/90 bg-surface p-3 shadow-pop", "max-w-[15rem]", cropped && "rounded-b-none border-b-0 pb-0", className)}>
      <div aria-hidden className="mx-auto mb-2 h-1.5 w-14 rounded-pill bg-fg/80" />
      {title && <div className="mb-2 border-b border-border pb-2 text-center">{title}</div>}
      {/* Focusable so the keyboard can scroll it. */}
      <div tabIndex={0} className={cn("space-y-1.5 overflow-y-auto rounded-control text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60", cropped ? "max-h-14" : "max-h-64")}>
        {on ? children : <p className="rounded-control bg-surface-muted p-3 text-center text-fg-muted">Hidden in the app: this feature is switched off in Settings › Role Preferences.</p>}
      </div>
    </figure>
  );
}
