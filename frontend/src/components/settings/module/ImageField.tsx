import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { IMAGE_MAX_MB, readImage } from "@/lib/settings/images";
import { cn } from "@/lib/utils";

/** A picture setting: what's there now, a drop zone to replace it, and remove. */
export function ImageField({
  value,
  onChange,
  alt,
  maxSize = 512,
  dark,
  id,
  "aria-describedby": describedBy,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  /** What the picture shows ("School logo"). */
  alt: string;
  maxSize?: number;
  /** Preview on a dark ground (the dark-mode logo). */
  dark?: boolean;
  id?: string;
  "aria-describedby"?: string;
}) {
  const [busy, setBusy] = useState(false);
  const take = async (files: File[]) => {
    setBusy(true);
    try {
      onChange(await readImage(files[0], maxSize));
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div id={id} role="group" aria-label={alt} aria-describedby={describedBy} aria-busy={busy || undefined} className="space-y-2">
      {value && (
        <div className="flex items-center gap-3">
          <span className={cn("flex h-16 w-28 shrink-0 items-center justify-center rounded-control border border-border p-1.5", dark ? "bg-fg" : "bg-surface-muted")}>
            <img src={value} alt={alt} className="max-h-full max-w-full object-contain" />
          </span>
          <Button variant="ghost" size="xs" shape="pill" onClick={() => onChange(null)}>
            <Trash2 aria-hidden />
            Remove
          </Button>
        </div>
      )}
      <FileDropzone
        compact
        accept=".png,.jpg,.jpeg,.webp,.svg"
        maxBytes={IMAGE_MAX_MB * 1024 * 1024}
        hint={`PNG, JPG, WebP or SVG · up to ${IMAGE_MAX_MB} MB`}
        onFiles={(files) => void take(files)}
        onError={(message) => toast.error(message)}
      />
    </div>
  );
}
