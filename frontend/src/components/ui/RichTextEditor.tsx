import { Fragment, useRef, type KeyboardEvent, type ReactNode } from "react";
import { Bold, Italic, Link2, List, ListOrdered, Paperclip, Smile, type LucideIcon } from "lucide-react";

import { Dropdown } from "@/components/ui/Dropdown";
import { cn } from "@/lib/utils";

/**
 * A lightweight rich-text editor: a textarea with a formatting toolbar that
 * writes simple markup (**bold**, _italic_, "- " bullets, "1. " numbers,
 * [text](url)). `RichText` renders the same markup for previews.
 * Toolbar: arrow keys move between buttons; Ctrl/⌘+B and Ctrl/⌘+I format.
 */
export function RichTextEditor({
  value,
  onChange,
  label,
  placeholder,
  rows = 6,
  onAttach,
  aside,
  footer,
  invalid,
  id,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  rows?: number;
  onAttach?: () => void;
  /** Right end of the toolbar (e.g. a text size menu). */
  aside?: ReactNode;
  /** Under the text area, inside the frame (e.g. an AI bar). */
  footer?: ReactNode;
  invalid?: boolean;
  id?: string;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);

  const apply = (fn: (text: string, start: number, end: number) => { text: string; start: number; end: number }) => {
    const el = ref.current;
    if (!el) return;
    const r = fn(value, el.selectionStart, el.selectionEnd);
    onChange(r.text);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(r.start, r.end);
    });
  };

  const wrap = (mark: string, fallback: string) =>
    apply((t, s, e) => {
      const sel = t.slice(s, e) || fallback;
      return { text: `${t.slice(0, s)}${mark}${sel}${mark}${t.slice(e)}`, start: s + mark.length, end: s + mark.length + sel.length };
    });

  const prefixLines = (numbered: boolean) =>
    apply((t, s, e) => {
      const lineStart = t.lastIndexOf("\n", s - 1) + 1;
      const block = t.slice(lineStart, e);
      const lines = block.split("\n").map((l, i) => `${numbered ? `${i + 1}. ` : "- "}${l.replace(/^(- |\d+\. )/, "")}`);
      const next = lines.join("\n");
      return { text: t.slice(0, lineStart) + next + t.slice(e), start: lineStart, end: lineStart + next.length };
    });

  const link = () =>
    apply((t, s, e) => {
      const sel = t.slice(s, e) || "link text";
      const md = `[${sel}](https://)`;
      return { text: t.slice(0, s) + md + t.slice(e), start: s + sel.length + 3, end: s + sel.length + 11 };
    });

  const insert = (str: string) => apply((t, s, e) => ({ text: t.slice(0, s) + str + t.slice(e), start: s + str.length, end: s + str.length }));

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.key.toLowerCase() === "b") {
      e.preventDefault();
      wrap("**", "bold text");
    } else if (e.key.toLowerCase() === "i") {
      e.preventDefault();
      wrap("_", "italic text");
    }
  };

  // Roving focus inside the toolbar.
  const onToolbarKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const buttons = [...(toolbar.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    buttons[(i + (e.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length]?.focus();
  };

  const tools: { icon: LucideIcon; label: string; run: () => void }[] = [
    { icon: Bold, label: "Bold (Ctrl+B)", run: () => wrap("**", "bold text") },
    { icon: Italic, label: "Italic (Ctrl+I)", run: () => wrap("_", "italic text") },
    { icon: List, label: "Bulleted list", run: () => prefixLines(false) },
    { icon: ListOrdered, label: "Numbered list", run: () => prefixLines(true) },
    { icon: Link2, label: "Link", run: link },
  ];

  return (
    <div className={cn("overflow-hidden rounded-tile border bg-surface focus-within:ring-2 focus-within:ring-primary/40", invalid ? "border-danger" : "border-border", className)}>
      <div ref={toolbar} role="toolbar" aria-label={`${label} formatting`} onKeyDown={onToolbarKey} className="flex items-center gap-0.5 border-b border-border px-2 py-1.5">
        {tools.map((t, i) => (
          <ToolButton key={t.label} icon={t.icon} label={t.label} onClick={t.run} tabIndex={i === 0 ? 0 : -1} />
        ))}
        <Dropdown
          label="Insert emoji"
          onSelect={insert}
          items={["🙂", "🙏", "🎉", "📚", "⚽", "📅", "⚠️", "✅"].map((x) => ({ value: x, label: x }))}
          trigger={
            <button type="button" tabIndex={-1} aria-label="Insert emoji" className={toolClass}>
              <Smile className="h-4 w-4" aria-hidden />
            </button>
          }
        />
        {onAttach && <ToolButton icon={Paperclip} label="Attach a file" onClick={onAttach} tabIndex={-1} />}
        {aside && <div className="ml-auto">{aside}</div>}
      </div>
      <textarea
        ref={ref}
        id={id}
        aria-label={label}
        aria-invalid={invalid || undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        rows={rows}
        placeholder={placeholder}
        className="block w-full resize-y bg-transparent px-4 py-3 text-sm leading-relaxed text-fg outline-none placeholder:text-fg-muted"
      />
      {footer}
    </div>
  );
}

const toolClass = "grid h-8 w-8 place-items-center rounded-control text-fg/80 transition-colors duration-fast hover:bg-surface-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

function ToolButton({ icon: Icon, label, onClick, tabIndex }: { icon: LucideIcon; label: string; onClick: () => void; tabIndex: number }) {
  return (
    <button type="button" onClick={onClick} tabIndex={tabIndex} aria-label={label} title={label} className={toolClass}>
      <Icon className="h-4 w-4" aria-hidden />
    </button>
  );
}

/* ── Rendering ────────────────────────────────────────────────────────── */

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|_[^_]+_|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) out.push(text.slice(last, i));
    const tok = m[0];
    if (tok.startsWith("**")) out.push(<strong key={i}>{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("_")) out.push(<em key={i}>{tok.slice(1, -1)}</em>);
    else {
      const [, label, href] = /\[([^\]]+)\]\(([^)]+)\)/.exec(tok) ?? [];
      out.push(
        <a key={i} href={href} target="_blank" rel="noreferrer" className="text-primary underline">
          {label}
        </a>,
      );
    }
    last = i + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Renders the editor's markup (bold, italic, links, bullet and numbered lists). */
export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const list = /^(- |\d+\. )/.exec(line);
    if (list) {
      const ordered = list[1] !== "- ";
      const items: string[] = [];
      while (i < lines.length && /^(- |\d+\. )/.test(lines[i])) items.push(lines[i++].replace(/^(- |\d+\. )/, ""));
      i--;
      const Tag = ordered ? "ol" : "ul";
      blocks.push(
        <Tag key={i} className={cn("ml-4 space-y-0.5", ordered ? "list-decimal" : "list-disc")}>
          {items.map((it, j) => (
            <li key={j}>{inline(it)}</li>
          ))}
        </Tag>,
      );
    } else if (line.trim()) blocks.push(<p key={i}>{inline(line)}</p>);
    else blocks.push(<Fragment key={i}>{i > 0 && <div className="h-1.5" />}</Fragment>);
  }
  return <div className={cn("space-y-1 break-words", className)}>{blocks}</div>;
}
