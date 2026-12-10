import { FileDown } from "lucide-react";

import { MessageExportPanel } from "@/components/messages/MessageExportPanel";
import { DetailCard } from "@/components/ui/DetailCard";
import { PremiumCard } from "@/components/ui/PremiumCard";
import { chatUserById } from "@/lib/messagesService";
import { useAuth } from "@/lib/auth";
import { messagesService, resolveCurrentChatUser } from "@/lib/messagesService";
import { formatDateTime as showDateTime } from "@/lib/format";

function formatDateTime(iso: string) {
  return showDateTime(iso, { style: "dayMonth" });
}

export function MessageExportPage() {
  const { user } = useAuth();
  if (!user) return null;
  const { id: currentUserId } = resolveCurrentChatUser(user);
  const exportEvents = messagesService.getAuditEvents().filter((e) => e.type === "message_exported");

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <PremiumCard className="p-5">
        <MessageExportPanel currentUserId={currentUserId} />
      </PremiumCard>

      <DetailCard icon={FileDown} title="Recent export activity">
        {exportEvents.length === 0 ? (
          <p className="py-6 text-center text-[0.75rem] text-muted-foreground">No exports recorded yet.</p>
        ) : (
          <div className="space-y-2">
            {exportEvents.map((e) => (
              <div key={e.id} className="rounded-lg bg-muted/40 px-3 py-2 text-[0.75rem]">
                <p className="text-foreground">
                  <span className="font-medium">{chatUserById(e.actorId)?.name ?? e.actorId}</span> — {e.detail}
                </p>
                <p className="mt-0.5 text-[0.6875rem] text-muted-foreground">{formatDateTime(e.timestamp)}</p>
              </div>
            ))}
          </div>
        )}
      </DetailCard>
    </div>
  );
}
