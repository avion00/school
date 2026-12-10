import { Paperclip } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import type { TicketMessage } from "@/api/types/helpdesk";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { downloadFile } from "@/api/files";
import { errorMessage } from "@/api/http";
import { formatDateTime } from "@/lib/format";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "");
}

function formatWhen(iso: string) {
  return formatDateTime(iso, { style: "dayMonth" });
}

export function TicketConversation({ messages, requesterName }: { messages: TicketMessage[]; requesterName: string }) {
  if (messages.length === 0) {
    return <p className="text-[0.75rem] text-muted-foreground">No messages yet.</p>;
  }
  return (
    <div className="space-y-3">
      {messages.map((m) => {
        const isRequester = m.author === requesterName;
        return (
          <div key={m.id} className={cn("flex gap-2.5", !isRequester && "flex-row-reverse")}>
            <Avatar className="h-7 w-7 shrink-0">
              <AvatarFallback className="text-[0.625rem] font-semibold">{initials(m.author)}</AvatarFallback>
            </Avatar>
            <div className={cn("max-w-[80%] rounded-2xl px-3.5 py-2.5", isRequester ? "rounded-tl-sm bg-muted" : "rounded-tr-sm bg-primary/10")}>
              <div className={cn("flex items-baseline gap-2", !isRequester && "flex-row-reverse")}>
                <span className="text-[0.75rem] font-semibold text-foreground">{m.author}</span>
                <span className="text-[0.65625rem] text-muted-foreground">{m.authorRole}</span>
              </div>
              <p className="mt-1 text-[0.78125rem] leading-relaxed text-foreground">{m.body}</p>
              {m.attachments.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {m.attachments.map((a) => (
                    <button key={a.id} type="button" title="Download"
                      onClick={() => downloadFile({ id: a.id, original_name: a.name, download_url: a.downloadUrl } as Parameters<typeof downloadFile>[0])
                        .catch((e) => toast.error(errorMessage(e)))}
                      className="inline-flex items-center gap-1 rounded-md bg-background/70 px-2 py-1 text-[0.6875rem] text-muted-foreground hover:text-foreground">
                      <Paperclip className="h-3 w-3" /> {a.name}
                    </button>
                  ))}
                </div>
              )}
              <p className={cn("mt-1.5 text-[0.65625rem] text-muted-foreground/70", !isRequester && "text-right")}>{formatWhen(m.timestamp)}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
