import type { ComponentProps } from "react";

import { ModulePage } from "@/components/layout/ModulePage";

/** The frame every exam page shares ("⌂ Exams / …"). */
export function ExamPage(props: Omit<ComponentProps<typeof ModulePage>, "root">) {
  return <ModulePage root={{ label: "Exams", to: "/exams" }} {...props} />;
}
