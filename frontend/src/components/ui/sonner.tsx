import { Toaster as Sonner } from "sonner";

import { useTheme } from "@/theme";

type ToasterProps = React.ComponentProps<typeof Sonner>;

export function Toaster(props: ToasterProps) {
  const { resolvedMode } = useTheme();
  return (
    <Sonner
      theme={resolvedMode}
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            "group toast rounded-card group-[.toaster]:border-border group-[.toaster]:bg-surface group-[.toaster]:text-fg group-[.toaster]:shadow-pop",
          description: "group-[.toast]:text-fg-muted",
          actionButton: "group-[.toast]:rounded-pill group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:rounded-pill group-[.toast]:bg-surface-muted group-[.toast]:text-fg-muted",
        },
      }}
      {...props}
    />
  );
}
