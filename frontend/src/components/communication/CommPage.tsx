import type { ComponentProps } from "react";

import { ModulePage } from "@/components/layout/ModulePage";

/** The frame every communication page shares ("⌂ Communication / …"). */
export function CommPage(props: Omit<ComponentProps<typeof ModulePage>, "root">) {
  return <ModulePage root={{ label: "Communication", to: "/communication" }} {...props} />;
}
