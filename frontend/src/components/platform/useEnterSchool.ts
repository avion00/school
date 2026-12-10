import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { usePlatformActions } from "@/hooks/usePlatform";

/** Super Admin: go into a school with full control, landing on `to` (a school route). */
export function useEnterSchool() {
  const navigate = useNavigate();
  const { manage } = usePlatformActions();
  const enter = (schoolId: string, to = "/") =>
    manage.mutateAsync(schoolId).then(
      () => navigate(to),
      (error: unknown) => toast.error(error instanceof Error ? error.message : "Couldn't open the school."),
    );
  return { enter, entering: manage.isPending ? manage.variables : null };
}
