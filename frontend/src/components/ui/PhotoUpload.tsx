import { useEffect, useId, useRef, useState } from "react";
import { Camera, Crop, RefreshCw, Trash2 } from "lucide-react";

import { PersonAvatar } from "@/components/ui/avatar";
import { ImageEditor } from "@/components/ui/ImageEditor";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Before editing: the editor crops and compresses it to ~100 KB. */
const DEFAULT_MAX_MB = 15;
const ACCEPT = "image/jpeg,image/png,image/webp";

export interface PhotoValue {
  url: string;
  file?: File;
}

/**
 * Round photo picker. Empty: dashed circle "Upload photo · JPG, PNG".
 * With a photo (or an illustration for `name`): the image plus Change / Remove.
 * Validates type and size and reports the problem through `onError`.
 * Every picked image goes through the editor (crop to a square, rotate,
 * zoom) and is saved compressed, so a 5 MB phone photo becomes ~100 KB.
 */
export function PhotoUpload({
  value,
  onChange,
  name,
  maxMb = DEFAULT_MAX_MB,
  onError,
  className,
}: {
  value: PhotoValue | null;
  onChange: (value: PhotoValue | null) => void;
  /** When set and there is no photo, shows the person's generated avatar (edit mode). */
  name?: string;
  maxMb?: number;
  onError?: (message: string) => void;
  className?: string;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [editing, setEditing] = useState<File | null>(null);

  // Revoke a picked photo's object URL once it is replaced (not on unmount:
  // the form keeps showing it after this step is left).
  const shown = useRef<string | null>(null);
  useEffect(() => {
    const url = value?.file ? value.url : null;
    if (shown.current && shown.current !== url) URL.revokeObjectURL(shown.current);
    shown.current = url;
  }, [value]);

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (!ACCEPT.split(",").includes(file.type)) return onError?.("Use a JPG or PNG image.");
    if (file.size > maxMb * 1024 * 1024) return onError?.(`Photo must be smaller than ${maxMb} MB.`);
    setEditing(file);
  };

  const hasImage = !!value || !!name;
  return (
    <div className={cn("flex flex-col items-center gap-3", className)}>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <ImageEditor
        open={!!editing}
        file={editing}
        preset="photo"
        onCancel={() => setEditing(null)}
        onDone={(r) => {
          setEditing(null);
          onChange({ url: r.url, file: r.file });
        }}
      />
      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          pick(e.dataTransfer.files[0]);
        }}
        className={cn(
          "group relative flex h-40 w-40 cursor-pointer items-center justify-center overflow-hidden rounded-pill transition-[border-color,background-color,transform] duration-normal ease-out",
          "focus-within:ring-2 focus-within:ring-primary/60 hover:scale-[1.02]",
          hasImage ? "bg-primary-soft" : "border-2 border-dashed border-border bg-surface-muted/50 hover:border-primary/50",
          dragOver && "border-primary bg-primary-soft",
        )}
      >
        {value ? (
          <img src={value.url} alt="Student photo" className="h-full w-full object-cover" />
        ) : name ? (
          <PersonAvatar name={name} size="2xl" className="h-full w-full" />
        ) : (
          <span className="flex flex-col items-center gap-1 text-center">
            <Camera className="h-7 w-7 text-fg" strokeWidth={1.75} aria-hidden />
            <span className="mt-1 text-sm font-medium text-fg">Upload photo</span>
            <span className="text-xs text-fg-muted">JPG, PNG</span>
          </span>
        )}
      </label>
      {hasImage && (
        <div className="flex items-center gap-3 text-sm">
          <button type="button" onClick={() => inputRef.current?.click()} className="flex items-center gap-1.5 font-medium text-primary hover:underline">
            <RefreshCw className="h-4 w-4" aria-hidden />
            Change
          </button>
          {value?.file && (
            <button type="button" onClick={() => setEditing(value.file ?? null)} className="flex items-center gap-1.5 font-medium text-primary hover:underline">
              <Crop className="h-4 w-4" aria-hidden />
              Edit
            </button>
          )}
          {value && (
            <button type="button" onClick={() => onChange(null)} className="flex items-center gap-1.5 text-fg-muted hover:text-danger">
              <Trash2 className="h-4 w-4" aria-hidden />
              Remove
            </button>
          )}
        </div>
      )}
      {value?.file && <p className="text-xs text-fg-muted">{formatBytes(value.file.size)} · optimised</p>}
    </div>
  );
}
