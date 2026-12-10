import { useEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { MessageCircle, X } from "lucide-react";

import { ChatHeader } from "@/components/messages/ChatHeader";
import { ConversationDetailsPanel } from "@/components/messages/ConversationDetailsPanel";
import { ConversationList } from "@/components/messages/ConversationList";
import { MessageComposer } from "@/components/messages/MessageComposer";
import { MessageThread } from "@/components/messages/MessageThread";
import { NewChatModal } from "@/components/messages/NewChatModal";
import { useConversation } from "@/hooks/useConversation";
import { useConversations } from "@/hooks/useConversations";
import { chatUserById } from "@/lib/messagesService";
import { CONVERSATION_FILTER_TABS, type ChatMessage, type ChatRole, type ConversationFilterTab } from "@/api/types/messages";
import { canViewAllConversations, needsApproval } from "@/lib/messagePermissions";
import { messagesService } from "@/lib/messagesService";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { errorMessage } from "@/api/http";

function chatUserLabel(id: string) {
  return chatUserById(id)?.name ?? "Someone";
}

export function ConversationLayout({
  currentUserId,
  currentUserRole,
  isPlatformAdmin,
  activeConversationId,
  onSelectConversation,
  onBack,
  autoOpenNewChat = false,
  tabs = CONVERSATION_FILTER_TABS,
}: {
  currentUserId: string;
  currentUserRole: ChatRole;
  isPlatformAdmin: boolean;
  activeConversationId?: string;
  onSelectConversation: (id: string) => void;
  onBack: () => void;
  autoOpenNewChat?: boolean;
  /** Which filter tabs to show in the left panel — defaults to the full admin set. */
  tabs?: readonly ConversationFilterTab[];
}) {
  const { conversations: allConversations } = useConversations();
  // Only the Platform Super Admin gets the unrestricted, all-conversations view (global
  // oversight is the point of that role). Every other role — Teacher
  // included — only ever sees conversations they actually participate in.
  const canSeeAll = canViewAllConversations(currentUserRole);
  const conversations = canSeeAll
    ? allConversations
    : allConversations.filter((c) => c.participantIds.includes(currentUserId));

  const { conversation: rawConversation, messages, typingUserIds, send, emitTyping } = useConversation(activeConversationId, currentUserId);
  // Defends against a forbidden conversation id being opened directly via URL —
  // e.g. a teacher can't view a conversation they aren't part of just by typing its id.
  const conversation = rawConversation && (canSeeAll || rawConversation.participantIds.includes(currentUserId))
    ? rawConversation
    : undefined;
  const [newChatOpen, setNewChatOpen] = useState(autoOpenNewChat);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);

  const loggedOpen = useRef<string | null>(null);
  useEffect(() => {
    if (conversation && isPlatformAdmin && !conversation.participantIds.includes(currentUserId)
        && loggedOpen.current !== conversation.id) {
      loggedOpen.current = conversation.id;
      messagesService.logConversationOpened(conversation.id, currentUserId);
    }
  }, [conversation, isPlatformAdmin, currentUserId]);

  useEffect(() => {
    setReplyingTo(null);
    setDetailsOpen(false);
  }, [activeConversationId]);

  const typingLabel = typingUserIds.length > 0 ? `${chatUserLabel(typingUserIds[0])} is typing...` : undefined;

  let composerDisabled = false;
  let composerReason: string | undefined;
  if (conversation?.locked) {
    composerDisabled = true;
    composerReason = "This conversation has been locked by an administrator.";
  } else if (conversation?.permissions?.whoCanSend === "admins" && !conversation.adminIds.includes(currentUserId) && !isPlatformAdmin) {
    composerDisabled = true;
    composerReason = "Only group admins can send messages here.";
  } else if (conversation && (conversation.type === "direct" || conversation.type === "support_request")) {
    const otherId = conversation.participantIds.find((id) => id !== currentUserId);
    const otherUser = otherId ? chatUserById(otherId) : undefined;
    if (otherUser && needsApproval(currentUserRole, otherUser.role)) {
      composerDisabled = true;
      composerReason = "Awaiting approval before you can message this user.";
    }
  }

  const fail = (e: unknown) => toast.error(errorMessage(e));

  function handleAction(action: "pin" | "mute" | "archive" | "lock" | "delete" | "export") {
    if (!conversation) return;
    switch (action) {
      case "pin": messagesService.togglePin(conversation.id); break;
      case "mute": messagesService.toggleMute(conversation.id); break;
      case "archive": messagesService.toggleArchive(conversation.id); break;
      case "lock": messagesService.toggleLock(conversation.id).catch(fail); break;
      case "delete":
        if (!window.confirm("Leave this conversation? It disappears from your list; others keep it.")) return;
        messagesService.deleteConversation(conversation.id).then(onBack).catch(fail);
        break;
      case "export":
        messagesService.exportConversation(conversation.id).then((data) => {
          const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
          const a = Object.assign(document.createElement("a"), { href: url, download: `conversation-${conversation.id}.json` });
          a.click();
          URL.revokeObjectURL(url);
        }).catch(fail);
        break;
    }
  }

  return (
    <div className="flex h-[calc(100vh-9.5rem)] gap-4">
      <aside
        className={cn(
          "w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-border/60 bg-card md:w-[22rem]",
          activeConversationId ? "hidden md:flex" : "flex",
        )}
      >
        <ConversationList
          conversations={conversations}
          currentUserId={currentUserId}
          activeConversationId={activeConversationId}
          onSelect={onSelectConversation}
          onNewChat={() => setNewChatOpen(true)}
          tabs={tabs}
        />
      </aside>

      <section
        className={cn(
          "min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border/60 bg-card",
          activeConversationId ? "flex" : "hidden md:flex",
        )}
      >
        {conversation ? (
          <>
            <ChatHeader
              conversation={conversation}
              currentUserId={currentUserId}
              onBack={onBack}
              onOpenDetails={() => setDetailsOpen(true)}
              onSearchInChat={() => setDetailsOpen(true)}
            />
            <MessageThread
              messages={messages}
              currentUserId={currentUserId}
              isGroup={conversation.type !== "direct" && conversation.type !== "support_request"}
              typingLabel={typingLabel}
              onReply={setReplyingTo}
              onPin={(id) => { messagesService.togglePinMessage(id).catch(fail); }}
              onDelete={(id) => { messagesService.deleteMessage(id).catch(fail); }}
              onReact={(id, emoji) => { messagesService.toggleReaction(id, emoji).catch(fail); }}
              onReport={(id) => {
                const reason = window.prompt("Why are you reporting this message?", "Inappropriate");
                if (reason === null) return;
                messagesService.flagMessage(id, reason || "Inappropriate")
                  .then(() => toast.success("Reported to the school's moderators.")).catch(fail);
              }}
              canModerate={isPlatformAdmin}
            />
            <MessageComposer
              onSend={async (body, attachments) => {
                await send(body, { attachmentIds: attachments.map((a) => a.id), replyTo: replyingTo?.id ?? null });
                setReplyingTo(null);
              }}
              onTyping={emitTyping}
              replyingTo={replyingTo ?? undefined}
              replyingToSender={replyingTo ? chatUserById(replyingTo.senderId) : undefined}
              onCancelReply={() => setReplyingTo(null)}
              disabled={composerDisabled}
              disabledReason={composerReason}
            />
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-muted-foreground">
            <MessageCircle className="h-10 w-10 text-muted-foreground/40" />
            <p className="text-[0.8125rem]">Select a conversation to start chatting</p>
          </div>
        )}
      </section>

      {conversation && (
        <DialogPrimitive.Root open={detailsOpen} onOpenChange={setDetailsOpen}>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/30 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 lg:bg-transparent" />
            <DialogPrimitive.Content
              className={cn(
                "fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col border-l border-border/60 bg-card shadow-2xl focus:outline-none",
                "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right data-[state=open]:duration-300 data-[state=closed]:duration-200",
              )}
            >
              <div className="flex shrink-0 items-center justify-between border-b border-border/60 px-4 py-3.5">
                <DialogPrimitive.Title className="text-[0.875rem] font-semibold text-foreground">Conversation details</DialogPrimitive.Title>
                <DialogPrimitive.Close className="rounded-lg p-1 text-muted-foreground hover:bg-muted">
                  <X className="h-4 w-4" />
                </DialogPrimitive.Close>
              </div>
              <ConversationDetailsPanel
                conversation={conversation}
                messages={messages}
                currentUserId={currentUserId}
                isPlatformAdmin={isPlatformAdmin}
                onTogglePin={() => handleAction("pin")}
                onToggleMute={() => handleAction("mute")}
                onToggleArchive={() => handleAction("archive")}
                onToggleLock={() => handleAction("lock")}
                onDeleteConversation={() => handleAction("delete")}
                onExport={() => handleAction("export")}
                onRemoveMember={(userId) => { messagesService.removeMember(conversation.id, userId).catch(fail); }}
                onAddMember={(userId) => { messagesService.addMember(conversation.id, userId).catch(fail); }}
                onSendTemplate={(text) => { send(text).catch(fail); setDetailsOpen(false); }}
              />
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      )}

      <NewChatModal
        open={newChatOpen}
        onOpenChange={setNewChatOpen}
        currentUserId={currentUserId}
        currentUserRole={currentUserRole}
        onCreated={onSelectConversation}
      />
    </div>
  );
}
