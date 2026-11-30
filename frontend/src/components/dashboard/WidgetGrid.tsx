import type { ReactNode } from "react";
import { LayoutDashboard } from "lucide-react";

import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { useSetting } from "@/hooks/settings/useSettings";
import { arrangeWidgets } from "@/lib/settings/widgets";
import { cn } from "@/lib/utils";

export interface DashboardWidget {
  id: string;
  node: ReactNode;
  /** columns taken in the three-column grid */
  span?: 1 | 2 | 3;
}

const SPAN = { 1: "", 2: "md:col-span-2", 3: "md:col-span-2 xl:col-span-3" } as const;

/**
 * A role's own arrangement of a dashboard tab (Settings › Role Preferences).
 * Returns the designed layout (`children`) while the role has made no choice.
 */
export function WidgetGrid({ widgets, children }: { widgets: DashboardWidget[]; children: ReactNode }) {
  const saved = useSetting("roles.widgets");
  if (!saved.length) return <>{children}</>;
  const order = arrangeWidgets(saved, widgets.map((w) => w.id));
  if (!order.length) {
    return (
      <Card className="p-card">
        <EmptyState icon={LayoutDashboard} title="Nothing to show here" description="Your role has no widgets on this view. They are chosen in Settings › Role Preferences." />
      </Card>
    );
  }
  return (
    <Stagger className="grid gap-grid md:grid-cols-2 xl:grid-cols-3">
      {order.map((id) => {
        const widget = widgets.find((w) => w.id === id)!;
        return (
          <StaggerItem key={id} className={cn(SPAN[widget.span ?? 1])}>
            {widget.node}
          </StaggerItem>
        );
      })}
    </Stagger>
  );
}
