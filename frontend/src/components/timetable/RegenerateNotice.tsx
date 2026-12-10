/** Says which sections' weeks no longer match the curriculum. */
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { usePeriodMismatches } from "@/hooks/timetable/useTimetable";
import { useFormat } from "@/hooks/useFormat";

export function RegenerateNotice({ sectionId }: { sectionId?: string }) {
  const format = useFormat();
  const all = usePeriodMismatches().data ?? [];
  const rows = sectionId ? all.filter((m) => m.sectionId === sectionId) : all;
  if (!rows.length) return null;
  const sections = [...new Set(rows.map((m) => m.short))];
  const first = rows[0];
  return (
    <Callout
      tone="warning"
      title={sectionId ? "This timetable needs regenerating" : `${format.number(sections.length)} ${sections.length === 1 ? "timetable needs" : "timetables need"} regenerating`}
      actions={
        !sectionId ? (
          <Button asChild size="sm" variant="outline">
            <Link to={`/timetable/class/${first.sectionId.replace("-", "/")}?mode=edit`}>Open {first.short}</Link>
          </Button>
        ) : undefined
      }
    >
      {sectionId ? "" : `${sections.slice(0, 8).join(", ")}${sections.length > 8 ? " and more" : ""}. `}
      The curriculum and the published week differ: {rows.slice(0, 3).map((m) => `${m.short} ${m.subject} has ${m.placed} of ${m.required} periods`).join("; ")}.
    </Callout>
  );
}
