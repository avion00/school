import type { ComponentProps } from "react";

import { PrintHost } from "@/components/finance/PrintHost";
import { ModulePage } from "@/components/layout/ModulePage";

/** The frame every finance page shares ("⌂ Finance / …"). */
export function FinancePage(props: Omit<ComponentProps<typeof ModulePage>, "root">) {
  return (
    <PrintHost>
      <ModulePage root={{ label: "Finance", to: "/finance" }} {...props} />
    </PrintHost>
  );
}
