/** The reply box: the words on top, one row of icon tools and Send underneath. */
import { forwardRef, useLayoutEffect, type RefObject } from "react";
import { FileText, Paperclip, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dropdown, type DropdownItem } from "@/components/ui/Dropdown";
import { IconButton, type IconButtonProps } from "@/components/ui/icon-button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** An icon button that says what it does on hover. Also works as a menu trigger. */
export const ToolButton = forwardRef<HTMLButtonElement, IconButtonProps>(function ToolButton({ size = "sm", ...props }, ref) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <IconButton ref={ref} size={size} {...props} />
      </TooltipTrigger>
      <TooltipContent>{props.label}</TooltipContent>
    </Tooltip>
  );
});

export function ChatComposer({
  draft,
  onDraft,
  onSend,
  sending,
  to,
  templates,
  onTemplate,
  onSuggest,
  inputRef,
}: {
  draft: string;
  onDraft: (text: string) => void;
  onSend: () => void;
  sending: boolean;
  /** Who the reply goes to (names the field). */
  to: string;
  templates: DropdownItem[];
  onTemplate: (id: string) => void;
  onSuggest: () => void;
  inputRef: RefObject<HTMLTextAreaElement>;
}) {
  // The field grows with the text, up to its max height.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [draft, inputRef]);

  return (
    <div data-chat-composer className="rounded-tile border border-border bg-surface shadow-sm transition-[border-color,box-shadow] duration-fast focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/20">
      <textarea
        ref={inputRef}
        value={draft}
        onChange={(e) => onDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            onSend();
          }
        }}
        rows={1}
        placeholder="Type a message…"
        aria-label={`Reply to ${to}`}
        // 16px on phones, so focusing the field doesn't zoom the page.
        className="block max-h-36 min-h-11 w-full resize-none bg-transparent px-3.5 pb-1 pt-3 text-base text-fg outline-none placeholder:text-fg-muted focus-visible:outline-none focus-visible:ring-0 sm:text-sm"
      />
      <div className="flex items-center gap-1 px-2 pb-2">
        <ToolButton icon={Paperclip} label="Attach a file" onClick={() => toast.message("Attachments upload with the backend.")} />
        <Dropdown
          label="Insert a template"
          align="start"
          className="max-h-72 w-64 overflow-y-auto"
          onSelect={onTemplate}
          items={templates}
          trigger={<ToolButton icon={FileText} label="Insert a template" />}
        />
        <ToolButton icon={Sparkles} label="Suggest a reply with AI" onClick={onSuggest} className="bg-ai-light text-ai hover:bg-ai-light hover:text-ai hover:brightness-95" />
        <p className="ml-auto mr-2 hidden truncate text-2xs text-fg-muted md:block">Enter to send · Shift + Enter for a new line</p>
        <Button shape="pill" size="icon" aria-label="Send" className="ml-auto shrink-0 md:ml-0" onClick={onSend} loading={sending} disabled={!draft.trim()}>
          <Send aria-hidden />
        </Button>
      </div>
    </div>
  );
}
