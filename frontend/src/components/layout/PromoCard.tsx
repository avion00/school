import type { LucideIcon } from "lucide-react";

/** A quiet one-line call to action on the sidebar (the "Parent App" promo). */
export function PromoCard({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action: { label: string; icon: LucideIcon; onClick: () => void };
}) {
  const ActionIcon = action.icon;
  return (
    <div className="flex items-center gap-3 rounded-tile border border-border/60 bg-surface-muted/60 p-2.5">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-control bg-primary-soft text-primary">
        <Icon className="h-[1.125rem] w-[1.125rem]" aria-hidden />
      </span>
      <p className="min-w-0 flex-1">
        <span className="block truncate text-body font-semibold text-fg">{title}</span>
        {description && <span className="block truncate text-2xs text-fg-muted">{description}</span>}
      </p>
      <button
        type="button"
        onClick={action.onClick}
        aria-label={action.label}
        title={action.label}
        className="grid h-8 w-8 shrink-0 place-items-center rounded-control border border-border bg-surface text-fg transition-colors duration-normal ease-out hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
      >
        <ActionIcon className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
