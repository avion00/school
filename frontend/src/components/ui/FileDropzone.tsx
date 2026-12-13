import { useId, useState, type ReactNode } from "react";
import { CloudUpload, FileSpreadsheet, FileText, X } from "lucide-react";

import { IconButton } from "@/components/ui/icon-button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatBytes } from "@/lib/format";
import { useUploadLimits } from "@/hooks/useUploadLimits";
import { allowedExtensions, uploadKind, uploadMaxBytes } from "@/lib/settings/platform/ops";
import { cn } from "@/lib/utils";


/**
 * Drag & drop area (also click / keyboard to browse) with type and size
 * checks. Rejections go to `onError`. Pair with <FileRow> to show the chosen
 * file with progress.
 */
export function FileDropzone({
  onFiles,
  accept,
  maxBytes,
  multiple,
  hint,
  onError,
  compact,
  className,
}: {
  onFiles: (files: File[]) => void;
  /** Comma-separated extensions, e.g. ".xlsx,.csv". */
  accept: string;
  maxBytes: number;
  multiple?: boolean;
  /** Second line, e.g. "Supports .xlsx, .csv · Max 5 MB". */
  hint?: ReactNode;
  onError?: (message: string) => void;
  compact?: boolean;
  className?: string;
}) {
  const id = useId();
  const [over, setOver] = useState(false);
  // The platform's upload limits (Platform Settings → Limits & Quotas) can only make these stricter.
  const limits = useUploadLimits();
  const exts = allowedExtensions(accept, limits);
  const max = uploadMaxBytes(uploadKind(accept), maxBytes, limits);

  const take = (list: FileList | null) => {
    const files = Array.from(list ?? []);
    const ok = files.filter((f) => {
      const ext = `.${f.name.split(".").pop()?.toLowerCase()}`;
      if (!exts.includes(ext)) {
        onError?.(exts.length ? `${f.name}: use ${exts.join(", ")} files.` : `${f.name}: this file type isn't allowed.`);
        return false;
      }
      if (f.size > max) {
        onError?.(`${f.name} is ${formatBytes(f.size)}. The largest file allowed is ${formatBytes(max)}.`);
        return false;
      }
      return true;
    });
    if (ok.length) onFiles(multiple ? ok : ok.slice(0, 1));
  };

  return (
    <label
      htmlFor={id}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files);
      }}
      className={cn(
        "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-tile border-2 border-dashed text-center",
        "transition-[border-color,background-color] duration-normal ease-out focus-within:ring-2 focus-within:ring-primary/60",
        compact ? "px-4 py-5" : "px-6 py-8",
        over ? "border-primary bg-primary-soft" : "border-border bg-surface-muted/40 hover:border-primary/50",
        className,
      )}
    >
      <input id={id} type="file" accept={accept} multiple={multiple} className="sr-only" onChange={(e) => { take(e.target.files); e.target.value = ""; }} />
      <CloudUpload className={cn("text-info transition-transform duration-normal", compact ? "h-7 w-7" : "h-10 w-10", over && "-translate-y-1")} strokeWidth={1.75} aria-hidden />
      <p className={cn("font-medium text-fg", compact ? "text-sm" : "text-lg")}>
        Drag &amp; drop your file here or <span className="text-primary underline-offset-2 hover:underline">Browse</span>
      </p>
      {hint && <p className="text-body text-fg-muted">{hint}</p>}
      {max < maxBytes && <p className="text-xs text-fg-muted">Largest file: {formatBytes(max)}</p>}
    </label>
  );
}

/** A chosen file: icon, name, size, progress, status chip and remove. */
export function FileRow({
  name,
  size,
  progress,
  status = "Uploaded",
  state = "done",
  detail,
  onRemove,
  className,
}: {
  name: string;
  size: number;
  /** 0–100; omit to hide the bar. */
  progress?: number;
  status?: string;
  /** "extracting": striped moving bar and a shimmering detail line instead of the status chip (e.g. CV auto-fill). */
  state?: "done" | "extracting";
  /** Line under the bar ("Extracting details… 12 fields found"). */
  detail?: ReactNode;
  onRemove?: () => void;
  className?: string;
}) {
  const sheet = /\.(xlsx|xls|csv)$/i.test(name);
  const Icon = sheet ? FileSpreadsheet : FileText;
  return (
    <div className={cn("flex items-center gap-4", className)}>
      <span className={cn("flex h-12 w-11 shrink-0 items-center justify-center rounded-control", sheet ? "bg-success text-primary-foreground" : "bg-info-soft text-info")}>
        <Icon className="h-6 w-6" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 sm:max-w-[12rem]">
        <p className="truncate text-sm font-medium text-fg">{name}</p>
        <p className="text-xs text-fg-muted">{formatBytes(size)}</p>
      </div>
      {state === "extracting" ? (
        <div className="min-w-0 flex-1 space-y-1.5" aria-live="polite">
          <ProgressBar value={progress ?? 70} striped label={`${name}: reading details`} />
          {detail && <p className="text-xs text-fg-muted">{detail}</p>}
        </div>
      ) : (
        <>
          {progress !== undefined && <ProgressBar value={progress} showValue label={`${name} upload progress`} className="hidden flex-1 sm:flex" />}
          <StatusChip tone="success" appearance="outline">{status}</StatusChip>
        </>
      )}
      {onRemove && <IconButton icon={X} label={`Remove ${name}`} size="sm" variant="outline" onClick={onRemove} />}
    </div>
  );
}
