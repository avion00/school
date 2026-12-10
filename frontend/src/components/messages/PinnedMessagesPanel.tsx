import { Pin } from "lucide-react";

import { chatUserById } from "@/lib/messagesService";
import { type ChatMessage } from "@/api/types/messages";

export function PinnedMessagesPanel({ messages, onJumpTo }: { messages: ChatMessage[]; onJumpTo?: (messageId: string) => void }) {
  const pinned = messages.filter((m) => m.pinned && !m.deleted);

  if (pinned.length === 0) {
    return <p className="py-4 text-center text-[0.75rem] text-muted-foreground">No pinned messages.</p>;
  }

  return (
    <div className="space-y-2">
      {pinned.map((m) => {
        const sender = chatUserById(m.senderId);
        return (
          <button
            key={m.id}
            onClick={() => onJumpTo?.(m.id)}
            className="flex w-full items-start gap-2 rounded-lg border border-border/60 bg-muted/30 p-2.5 text-left hover:bg-muted/60"
          >
            <Pin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <p className="text-[0.71875rem] font-medium text-foreground">{sender?.name ?? "Unknown"}</p>
              <p className="truncate text-[0.75rem] text-muted-foreground">{m.body || (m.attachments[0]?.name ?? "Attachment")}</p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
