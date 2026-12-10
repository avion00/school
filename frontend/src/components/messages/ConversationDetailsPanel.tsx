import { useState, useEffect } from "react";
import {
  Archive, BellOff, Download, Flag, FolderOpen, Lock, LogOut,
  Pin, ScrollText, ShieldAlert, Trash2, UserPlus,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import { GroupMembersPanel } from "@/components/messages/GroupMembersPanel";
import { ParentMessageTemplate } from "@/components/messages/ParentMessageTemplate";
import { PinnedMessagesPanel } from "@/components/messages/PinnedMessagesPanel";
import { SharedFilesPanel } from "@/components/messages/SharedFilesPanel";
import { Button } from "@/components/ui/button";
import { chatUserById } from "@/lib/messagesService";
import type { ChatMessage, ChatUser, Conversation } from "@/api/types/messages";
import { messagesService } from "@/lib/messagesService";

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="border-b border-border/60 px-4 py-4 last:border-b-0">
      <div className="mb-2.5 flex items-center justify-between">
        <p className="text-[0.65625rem] font-bold uppercase tracking-widest text-muted-foreground/60">{title}</p>
        {action}
      </div>
      {children}
    </div>
  );
}

export function ConversationDetailsPanel({
  conversation,
  messages,
  currentUserId,
  isPlatformAdmin,
  onTogglePin,
  onToggleMute,
  onToggleArchive,
  onToggleLock,
  onDeleteConversation,
  onExport,
  onRemoveMember,
  onAddMember,
  onSendTemplate,
}: {
  conversation: Conversation;
  messages: ChatMessage[];
  currentUserId: string;
  isPlatformAdmin: boolean;
  onTogglePin: () => void;
  onToggleMute: () => void;
  onToggleArchive: () => void;
  onToggleLock: () => void;
  onDeleteConversation: () => void;
  onExport: () => void;
  onRemoveMember: (userId: string) => void;
  onAddMember: (userId: string) => void;
  /** Sends a quick-template message straight into this conversation (teacher parent/student chats). */
  onSendTemplate?: (text: string) => void;
}) {
  const navigate = useNavigate();
  const [showAddMember, setShowAddMember] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [contacts, setContacts] = useState<ChatUser[]>([]);
  useEffect(() => {
    if (!showAddMember) return;
    let cancelled = false;
    const t = setTimeout(() => {
      messagesService.searchContacts(memberSearch.trim()).then((rows) => { if (!cancelled) setContacts(rows); }).catch(() => undefined);
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [showAddMember, memberSearch]);
  const isGroupLike = conversation.type !== "direct" && conversation.type !== "support_request";
  const isAdminOfGroup = conversation.adminIds.includes(currentUserId);
  const canManageGroup = isPlatformAdmin || isAdminOfGroup;
  const candidates = contacts.filter((u) => !conversation.participantIds.includes(u.id));
  const auditForConversation = messagesService.getAuditEvents().filter((e) => e.conversationId === conversation.id).slice(0, 4);

  const otherUserId = !isGroupLike ? conversation.participantIds.find((id) => id !== currentUserId) : undefined;
  const otherUser = otherUserId ? chatUserById(otherUserId) : undefined;

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      {otherUser?.role === "Parent" && onSendTemplate && (
        <Section title="Quick templates">
          <ParentMessageTemplate onSelect={(text) => onSendTemplate(text.replace("{student}", "your child"))} />
        </Section>
      )}

      {isGroupLike && !isPlatformAdmin && (
        <Section title="Class actions">
          <Button variant="outline" size="sm" className="h-7 gap-1.5 text-[0.6875rem]" onClick={() => navigate("/teacher/materials")}>
            <FolderOpen className="h-3.5 w-3.5" /> Share material
          </Button>
        </Section>
      )}

      <Section title="Conversation info">
        <p className="text-[0.78125rem] text-muted-foreground">
          {isGroupLike ? `${conversation.participantIds.length} members` : "Direct conversation"} · Created via SchoolOS Messages
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="h-7 gap-1.5 text-[0.71875rem]" onClick={onToggleMute}>
            <BellOff className="h-3.5 w-3.5" /> {conversation.muted ? "Unmute" : "Mute"}
          </Button>
          <Button variant="outline" size="sm" className="h-7 gap-1.5 text-[0.71875rem]" onClick={onTogglePin}>
            <Pin className="h-3.5 w-3.5" /> {conversation.pinned ? "Unpin" : "Pin"}
          </Button>
          <Button variant="outline" size="sm" className="h-7 gap-1.5 text-[0.71875rem]" onClick={onToggleArchive}>
            <Archive className="h-3.5 w-3.5" /> {conversation.archived ? "Unarchive" : "Archive"}
          </Button>
        </div>
      </Section>

      {isGroupLike && (
        <Section
          title={`Members (${conversation.participantIds.length})`}
          action={
            canManageGroup && (
              <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setShowAddMember((s) => !s)} aria-label="Add member">
                <UserPlus className="h-3.5 w-3.5" />
              </Button>
            )
          }
        >
          {showAddMember && (
            <div className="mb-2 max-h-48 space-y-0.5 overflow-y-auto rounded-lg border border-border/60 p-1.5">
              <input value={memberSearch} onChange={(e) => setMemberSearch(e.target.value)} placeholder="Search people…"
                className="mb-1 h-8 w-full rounded-md border border-input bg-background px-2 text-[0.75rem] focus:outline-none focus:ring-1 focus:ring-ring" />
              {candidates.length === 0 ? (
                <p className="px-2 py-1.5 text-[0.71875rem] text-muted-foreground">No one else to add.</p>
              ) : (
                candidates.map((u) => (
                  <button
                    key={u.id}
                    onClick={() => { onAddMember(u.id); setShowAddMember(false); }}
                    className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-[0.75rem] hover:bg-muted"
                  >
                    <span>{u.name}</span>
                    <span className="text-[0.65625rem] text-muted-foreground">{u.role}</span>
                  </button>
                ))
              )}
            </div>
          )}
          <GroupMembersPanel conversation={conversation} canRemove={canManageGroup} onRemoveMember={onRemoveMember} />
        </Section>
      )}

      <Section title="Pinned messages">
        <PinnedMessagesPanel messages={messages} />
      </Section>

      <Section title="Shared files">
        <SharedFilesPanel messages={messages} />
      </Section>

      {!canManageGroup && isGroupLike && (
        <Section title="Membership">
          <Button variant="outline" size="sm" className="h-8 w-full gap-1.5 text-[0.75rem] text-destructive hover:text-destructive">
            <LogOut className="h-3.5 w-3.5" /> Leave group
          </Button>
        </Section>
      )}

      {isPlatformAdmin && (
        <Section title="Platform Super Admin tools">
          <div className="space-y-2">
            <p className="rounded-lg bg-amber-50 px-2.5 py-2 text-[0.6875rem] text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
              <ShieldAlert className="mr-1 inline h-3 w-3" /> Platform Super Admin conversation access is logged for audit and safety.
            </p>
            <Button variant="outline" size="sm" className="h-8 w-full justify-start gap-2 text-[0.75rem]" onClick={onExport}>
              <Download className="h-3.5 w-3.5" /> Export conversation
            </Button>
            <Button variant="outline" size="sm" className="h-8 w-full justify-start gap-2 text-[0.75rem]" onClick={onToggleLock}>
              <Lock className="h-3.5 w-3.5" /> {conversation.locked ? "Unlock" : "Lock"} conversation
            </Button>
            <Button variant="outline" size="sm" className="h-8 w-full justify-start gap-2 text-[0.75rem]" onClick={() => navigate("/messages/moderation")}>
              <Flag className="h-3.5 w-3.5" /> View in moderation
            </Button>
            <Button
              variant="outline" size="sm"
              className="h-8 w-full justify-start gap-2 text-[0.75rem] text-destructive hover:text-destructive"
              onClick={onDeleteConversation}
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete conversation
            </Button>
          </div>

          {auditForConversation.length > 0 && (
            <div className="mt-3">
              <p className="mb-1.5 flex items-center gap-1 text-[0.6875rem] font-medium text-muted-foreground">
                <ScrollText className="h-3 w-3" /> Recent audit trail
              </p>
              <div className="space-y-1">
                {auditForConversation.map((e) => (
                  <div key={e.id} className="rounded-lg bg-muted/40 px-2 py-1.5 text-[0.6875rem] text-muted-foreground">
                    <span className="font-medium text-foreground">{chatUserById(e.actorId)?.name ?? e.actorId}</span> — {e.detail}
                  </div>
                ))}
              </div>
            </div>
          )}
        </Section>
      )}
    </div>
  );
}
