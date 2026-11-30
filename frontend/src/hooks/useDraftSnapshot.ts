/**
 * Keeps a form's unsaved changes across a forced sign-out. Pass the dirty
 * values or a function reading them (null when there is nothing unsaved), and
 * how to put them back.
 */
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { useSession } from "@/components/access/useAccess";
import { registerDraft, takeDraft } from "@/lib/drafts";

export function useDraftSnapshot<T>(key: string, draft: T | (() => T) | null | undefined, restore: (saved: T) => void, ready = true) {
  const { user } = useSession();
  const current = useRef(draft);
  current.current = draft;
  const apply = useRef(restore);
  apply.current = restore;

  // A getter reads the values at the moment of saving (form libraries keep them outside React state).
  useEffect(() => registerDraft(key, { snapshot: () => (typeof current.current === "function" ? (current.current as () => T)() : (current.current ?? null)) }), [key]);

  useEffect(() => {
    if (!ready) return;
    const saved = takeDraft<T>(user.id, key);
    if (saved === null) return;
    apply.current(saved);
    toast.success("We restored your unsaved changes.", { id: "draft-restored" });
  }, [key, user.id, ready]);
}
