import { useQuery } from "@tanstack/react-query";

/**
 * Unread inbox conversations for the sidebar badge. The communication store
 * loads on demand, so the app shell doesn't pull it into the main bundle.
 * Under ["comm"], so every communication write refreshes it.
 */
export const useInboxUnread = (enabled = true) =>
  useQuery({
    queryKey: ["comm", "inbox-unread"],
    queryFn: async () => (await import("@/services/inboxService")).unreadConversations(),
    enabled,
    refetchInterval: 15_000,
    staleTime: 5_000,
  });
