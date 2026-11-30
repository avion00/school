import { Download, Eye, FileImage, FileText } from "lucide-react";

import { Card } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatBytes } from "@/lib/format";

/** A stored document: type icon, name, size/date, verified chip, preview and download. */
export function FileCard({
  title,
  fileName,
  size,
  date,
  verified,
  url,
}: {
  title: string;
  fileName: string;
  size: number;
  date: string;
  verified?: boolean;
  /** When null the actions are disabled (file not available in this environment). */
  url: string | null;
}) {
  const image = /\.(png|jpe?g|webp)$/i.test(fileName);
  const Icon = image ? FileImage : FileText;
  return (
    <Card interactive className="h-full">
      <div className="flex h-full flex-col gap-4 p-card">
        <div className="flex items-start justify-between gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-tile bg-info-soft text-info">
            <Icon className="h-6 w-6" aria-hidden />
          </span>
          <StatusChip tone={verified ? "success" : "warning"} dot>
            {verified ? "Verified" : "Pending"}
          </StatusChip>
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-fg">{title}</p>
          <p className="truncate text-xs text-fg-muted">
            {fileName} · {formatBytes(size)} · {date}
          </p>
        </div>
        <div className="mt-auto flex gap-2">
          <IconButton icon={Eye} label={`Preview ${title}`} variant="outline" size="sm" disabled={!url} onClick={() => url && window.open(url, "_blank", "noopener")} />
          <IconButton
            icon={Download}
            label={`Download ${title}`}
            variant="outline"
            size="sm"
            disabled={!url}
            onClick={() => {
              if (!url) return;
              const a = document.createElement("a");
              a.href = url;
              a.download = fileName;
              a.click();
            }}
          />
        </div>
      </div>
    </Card>
  );
}
