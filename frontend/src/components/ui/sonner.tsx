import type { CSSProperties } from "react";
import { Check, Info, Loader2, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { Toaster as Sonner } from "sonner";

import { cn } from "@/lib/utils";
import { useTheme } from "@/theme";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const tile = (Icon: LucideIcon, tone: string, iconClass?: string) => (
  <span aria-hidden className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-tile", tone)}>
    <Icon className={cn("h-[1.125rem] w-[1.125rem]", iconClass)} strokeWidth={2.25} />
  </span>
);

const ICONS = {
  success: tile(Check, "bg-success-soft text-success"),
  error: tile(X, "bg-danger-soft text-danger"),
  warning: tile(TriangleAlert, "bg-warning-soft text-warning"),
  info: tile(Info, "bg-primary-soft text-primary"),
  loading: tile(Loader2, "bg-primary-soft text-primary", "animate-spin"),
};

/** Under the top bar, so a toast never covers the account menu or the bell. */
const OFFSET = { top: "calc(var(--topbar-height) + 0.5rem)", right: "1rem", left: "1rem" };
const MOBILE_OFFSET = { top: "calc(var(--topbar-height) + 0.5rem)", right: "0.75rem", left: "0.75rem" };

/** Where every toast is drawn. Its look lives in `styles/toast.css`. */
export function Toaster(props: ToasterProps) {
  const { resolvedMode } = useTheme();
  return (
    <Sonner
      theme={resolvedMode}
      position="top-right"
      closeButton
      gap={10}
      offset={OFFSET}
      mobileOffset={MOBILE_OFFSET}
      style={{ "--width": "23rem" } as CSSProperties}
      icons={ICONS}
      toastOptions={{ unstyled: true, classNames: { toast: "app-toast" } }}
      {...props}
    />
  );
}
