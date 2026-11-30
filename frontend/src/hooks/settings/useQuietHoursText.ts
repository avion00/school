import { useSchoolSetting } from "@/hooks/settings/useSettings";
import { useFormat } from "@/hooks/useFormat";

/** The school's quiet hours in words ("9:00 PM – 7:00 AM"), or null when they are off. */
export function useQuietHoursText() {
  const on = useSchoolSetting("messaging.quietEnabled");
  const from = useSchoolSetting("messaging.quietFrom");
  const to = useSchoolSetting("messaging.quietTo");
  const format = useFormat();
  return on ? { range: `${format.time(from)} – ${format.time(to)}`, until: format.time(to) } : null;
}
