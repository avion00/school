import { useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Sparkles } from "lucide-react";

import { AiBadge, AiText } from "@/components/ai/AiBits";
import { ShimmerText } from "@/components/motion/ShimmerText";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { fieldControlClass } from "@/components/ui/input";
import { listItemIn } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { AIChatMessage } from "@/types/ai";

export interface AIAssistantPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Sends the whole conversation, resolves with the assistant's reply. */
  onSend: (messages: AIChatMessage[]) => Promise<AIChatMessage>;
  suggestions?: string[];
  title?: string;
  intro?: string;
}

let counter = 0;
const message = (role: AIChatMessage["role"], text: string): AIChatMessage => ({
  id: `msg-${Date.now()}-${counter++}`,
  role,
  text,
  at: new Date().toISOString(),
});

/**
 * "Ask AI" slide-over: message list, suggested prompts and a composer.
 * Replies come from `onSend` (the AI service), so the panel works with the
 * mock today and a real model later.
 */
export function AIAssistantPanel({
  open,
  onOpenChange,
  onSend,
  suggestions = [],
  title = "Ask AI",
  intro = "Ask about staff, leave, workloads or attendance. I answer from your school's data.",
}: AIAssistantPanelProps) {
  const [messages, setMessages] = useState<AIChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, thinking]);

  const send = async (text: string) => {
    const clean = text.trim();
    if (!clean || thinking) return;
    const next = [...messages, message("user", clean)];
    setMessages(next);
    setDraft("");
    setThinking(true);
    try {
      const reply = await onSend(next);
      setMessages((m) => [...m, reply.text ? reply : message("assistant", "I couldn't find anything for that.")]);
    } catch {
      setMessages((m) => [...m, message("assistant", "Sorry, I couldn't reach the assistant. Please try again.")]);
    } finally {
      setThinking(false);
      inputRef.current?.focus();
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void send(draft);
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      widthClassName="max-w-md"
      title={
        <span className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-ai" aria-hidden />
          {title}
        </span>
      }
      headerAction={<AiBadge>Beta</AiBadge>}
      footer={
        <form onSubmit={submit} className="flex items-center gap-2">
          <label htmlFor="ai-composer" className="sr-only">
            Message
          </label>
          <input
            id="ai-composer"
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ask anything…"
            autoComplete="off"
            className={cn(fieldControlClass, "h-11 flex-1 rounded-pill px-4")}
          />
          <Button type="submit" variant="ai" size="icon" shape="pill" aria-label="Send" disabled={!draft.trim() || thinking}>
            <ArrowUp aria-hidden />
          </Button>
        </form>
      }
    >
      <div ref={listRef} className="flex h-full flex-col gap-3 overflow-y-auto p-5" aria-live="polite">
        <div className="rounded-card bg-ai-gradient p-4 text-sm text-fg">
          <p className="font-medium">Hi! 👋</p>
          <p className="mt-1 text-fg-muted">{intro}</p>
        </div>

        <AnimatePresence initial={false}>
          {messages.map((m) => (
            <motion.div
              key={m.id}
              variants={listItemIn}
              initial="hidden"
              animate="show"
              className={cn(
                "max-w-[85%] rounded-card px-4 py-2.5 text-sm",
                m.role === "user" ? "self-end bg-primary text-primary-foreground" : "self-start bg-ai-light text-fg",
              )}
            >
              {m.role === "assistant" ? <AiText text={m.text} /> : m.text}
            </motion.div>
          ))}
        </AnimatePresence>

        {thinking && (
          <p className="flex items-center gap-2 self-start px-1 text-xs" role="status">
            <Sparkles className="h-3.5 w-3.5 text-ai" aria-hidden />
            <ShimmerText>Thinking…</ShimmerText>
          </p>
        )}

        {messages.length === 0 && suggestions.length > 0 && (
          <div className="mt-auto space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-fg-muted">Try asking</p>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <Button key={s} variant="ai-outline" size="xs" shape="pill" onClick={() => void send(s)}>
                  {s}
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
    </Drawer>
  );
}
