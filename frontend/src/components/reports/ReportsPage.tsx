import type { ComponentProps } from "react";

import { ModulePage } from "@/components/layout/ModulePage";

/** The frame every reports page shares ("⌂ Reports / …"). */
export function ReportsPage(props: Omit<ComponentProps<typeof ModulePage>, "root">) {
  return <ModulePage root={{ label: "Reports", to: "/reports" }} {...props} />;
}
