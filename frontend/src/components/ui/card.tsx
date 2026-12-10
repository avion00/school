import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { ArrowUpRight, MoreVertical, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAllowed } from "@/components/access/useAccess";
import type { Permission } from "@/lib/access/permissions";
import { IconButton, iconButtonVariants } from "@/components/ui/icon-button";
import { PatternBackground } from "@/components/ui/PatternBackground";
import { cn } from "@/lib/utils";

/* ── Card surface ─────────────────────────────────────────────────────── */

const cardVariants = cva("relative isolate rounded-card", {
  variants: {
    variant: {
      default: "border border-border/60 bg-card text-card-foreground shadow-card",
      /** Solid brand gradient with a wave pattern (e.g. "Total Students"). */
      highlighted:
        "overflow-hidden bg-gradient-to-br from-primary-dark via-primary to-primary-mid text-primary-foreground shadow-card",
      /** Deep brand surface with contour lines (countdown, promo, totals). */
      "dark-pattern": "overflow-hidden bg-primary-dark text-primary-foreground shadow-card",
      /** AI / automation features only: soft violet gradient with a slow glow (see index.css `.ai-glow`). */
      ai: "ai-glow border border-ai/20 bg-ai-gradient text-fg shadow-card",
      /** No chrome — for nesting inside another card. */
      plain: "",
    },
    /** Hover lift + press. The hover shadow is an ::after layer faded with opacity (GPU-cheap). */
    interactive: {
      true: [
        "transition-transform duration-normal ease-out hover:-translate-y-0.5 active:scale-[0.99]",
        "after:pointer-events-none after:absolute after:inset-0 after:-z-10 after:rounded-card after:shadow-card-hover",
        "after:opacity-0 after:transition-opacity after:duration-normal after:ease-out hover:after:opacity-100",
      ],
      false: "",
    },
  },
  defaultVariants: { variant: "default", interactive: false },
});

export type CardVariant = NonNullable<VariantProps<typeof cardVariants>["variant"]>;

export interface CardMenuItem {
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  tone?: "default" | "danger";
  /** Hidden from users without it. */
  permission?: Permission;
}

export interface CardArrowAction {
  label: string;
  /** Internal route — renders a link. */
  to?: string;
  onClick?: () => void;
  /** Replaces the ↗ glyph (e.g. a chevron). */
  icon?: LucideIcon;
}

export interface CardProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "title">,
    VariantProps<typeof cardVariants> {
  /** When set, a header bar (icon · title · actions · ⋮ · ↗) is rendered above the children. */
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: LucideIcon;
  iconStyle?: "plain" | "tile";
  actions?: React.ReactNode;
  menu?: CardMenuItem[];
  arrow?: CardArrowAction;
  /** On narrow cards the header actions drop under the title instead of squeezing it. */
  wrapHeader?: boolean;
  /** Classes for the body wrapper (only used when `title` is set). */
  bodyClassName?: string;
  as?: "div" | "section" | "article";
}

/**
 * Card surface. Legacy usage (`<Card className="p-6">…</Card>`) keeps
 * working; passing `title` renders the dashboard-style header bar and pads
 * the body with the card spacing token.
 */
const Card = React.forwardRef<HTMLDivElement, CardProps>(
  (
    {
      className,
      variant,
      interactive,
      title,
      subtitle,
      icon,
      iconStyle,
      actions,
      menu,
      arrow,
      bodyClassName,
      wrapHeader,
      as: Tag = "div",
      children,
      ...props
    },
    ref,
  ) => {
    const tone = variant === "highlighted" || variant === "dark-pattern" ? "inverse" : "default";
    return (
      <Tag ref={ref} data-motion="card" className={cn(cardVariants({ variant, interactive }), className)} {...props}>
        {variant === "highlighted" && <PatternBackground variant="waves" className="-z-10" />}
        {variant === "dark-pattern" && <PatternBackground variant="contour" className="-z-10" />}
        {title ? (
          <div className="flex h-full flex-col p-card">
            <CardHeading
              title={title}
              subtitle={subtitle}
              icon={icon}
              iconStyle={iconStyle}
              actions={actions}
              menu={menu}
              arrow={arrow}
              tone={tone}
              wrap={wrapHeader}
            />
            <div className={cn("mt-card-body min-h-0 flex-1", bodyClassName)}>{children}</div>
          </div>
        ) : (
          children
        )}
      </Tag>
    );
  },
);
Card.displayName = "Card";

/* ── Header bar ───────────────────────────────────────────────────────── */

export function CardHeading({
  title,
  subtitle,
  icon: Icon,
  iconStyle = "plain",
  actions,
  menu,
  arrow,
  tone = "default",
  wrap,
  className,
}: Pick<CardProps, "title" | "subtitle" | "icon" | "iconStyle" | "actions" | "menu" | "arrow"> & {
  tone?: "default" | "inverse";
  wrap?: boolean;
  className?: string;
}) {
  const inverse = tone === "inverse";
  return (
    <div className={cn("flex items-center gap-3", wrap && "flex-wrap gap-y-2", className)}>
      {Icon &&
        (iconStyle === "tile" ? (
          <span
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-tile",
              inverse ? "bg-surface/15 text-primary-foreground" : "bg-primary-soft text-primary",
            )}
          >
            <Icon className="h-5 w-5" aria-hidden />
          </span>
        ) : (
          <Icon className={cn("h-5 w-5 shrink-0", inverse ? "text-primary-foreground" : "text-primary")} aria-hidden />
        ))}
      <div className={cn("min-w-0 flex-1", wrap && "basis-[11rem]")}>
        <h3 className={cn("truncate text-title font-semibold tracking-tight", inverse ? "text-primary-foreground" : "text-fg")}>
          {title}
        </h3>
        {subtitle && (
          <p className={cn("truncate text-xs", inverse ? "text-primary-foreground/75" : "text-fg-muted")}>{subtitle}</p>
        )}
      </div>
      {(actions || menu || arrow) && (
        <div className={cn("flex shrink-0 items-center gap-2", wrap && "ml-auto max-w-full flex-wrap justify-end")}>
          {actions}
          {menu && <CardMenu items={menu} tone={tone} />}
          {arrow && <ArrowButton {...arrow} tone={tone} />}
        </div>
      )}
    </div>
  );
}

/* ── ↗ arrow-circle button ─────────────────────────────────────────────── */

export function ArrowButton({ label, to, onClick, icon: Icon = ArrowUpRight, tone = "default" }: CardArrowAction & { tone?: "default" | "inverse" }) {
  const variant = tone === "inverse" ? "glass" : "outline";
  if (to) {
    return (
      <Link to={to} aria-label={label} className={iconButtonVariants({ variant, size: "sm" })}>
        <Icon aria-hidden />
      </Link>
    );
  }
  return <IconButton icon={Icon} label={label} size="sm" variant={variant} onClick={onClick} />;
}

/* ── ⋮ menu ───────────────────────────────────────────────────────────── */

export function CardMenu({ items, tone = "default", label = "More options" }: { items: CardMenuItem[]; tone?: "default" | "inverse"; label?: string }) {
  const shown = useAllowed()(items);
  if (!shown.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton icon={MoreVertical} label={label} size="xs" variant={tone === "inverse" ? "glass" : "ghost"} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[10rem]">
        {shown.map(({ label: itemLabel, icon: ItemIcon, onSelect, tone: itemTone }) => (
          <DropdownMenuItem
            key={itemLabel}
            onSelect={onSelect}
            className={cn(itemTone === "danger" && "text-danger focus:bg-danger-soft focus:text-danger")}
          >
            {ItemIcon && <ItemIcon aria-hidden />}
            {itemLabel}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* ── Legacy shadcn pieces (used by existing pages) ────────────────────── */

const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("flex flex-col space-y-1.5 p-6", className)} {...props} />
));
CardHeader.displayName = "CardHeader";

const CardTitle = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("text-2xl font-semibold leading-none tracking-tight", className)} {...props} />
));
CardTitle.displayName = "CardTitle";

const CardDescription = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("text-sm text-muted-foreground", className)} {...props} />
));
CardDescription.displayName = "CardDescription";

const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("p-6 pt-0", className)} {...props} />
));
CardContent.displayName = "CardContent";

const CardFooter = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("flex items-center p-6 pt-0", className)} {...props} />
));
CardFooter.displayName = "CardFooter";

export { Card, CardHeader, CardFooter, CardTitle, CardDescription, CardContent, cardVariants };
