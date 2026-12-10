import { Building2 } from "lucide-react";
import { useState } from "react";

import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { useAuth } from "@/lib/auth";
import { MOCK_AUTH } from "@/services/source";

const ALL = "__all__";

/**
 * Header control for staff who work across several schools of one organization.
 * Hidden for everyone with a single school. The choice scopes every screen: the
 * records shown, new records, permissions and the school's "today".
 */
export function SchoolSwitcher() {
  const { user, switchSchool } = useAuth();
  const [busy, setBusy] = useState(false);
  // With demo data, switching schools is in the account menu.
  if (MOCK_AUTH || !user || user.schools.length < 2) return null;

  const options = [
    ...(user.can_view_all_schools ? [{ value: ALL, label: "All schools" }] : []),
    ...user.schools.map((s) => ({ value: s.id, label: s.name })),
  ];

  const onChange = async (value: string) => {
    setBusy(true);
    try {
      await switchSchool(value === ALL ? null : value);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-1.5" title="School you're working in">
      <Building2 className="hidden h-4 w-4 shrink-0 text-muted-foreground/70 sm:block" aria-hidden="true" />
      <PremiumSelect
        value={user.active_school ?? ALL}
        onChange={onChange}
        options={options}
        disabled={busy}
        className="h-8 w-[9.5rem] text-[0.8125rem] sm:w-[12rem]"
      />
    </div>
  );
}
