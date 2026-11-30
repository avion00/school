import { FileSpreadsheet, FileText, Sheet, Upload } from "lucide-react";

import { useMay } from "@/components/access/useAccess";
import type { Permission } from "@/lib/access/permissions";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export type ExportFormat = "csv" | "excel" | "pdf";

const ITEMS: { format: ExportFormat; label: string; icon: typeof FileText }[] = [
  { format: "csv", label: "CSV", icon: Sheet },
  { format: "excel", label: "Excel (.xlsx)", icon: FileSpreadsheet },
  { format: "pdf", label: "PDF (print)", icon: FileText },
];

/** Header "Export" button with a format menu. */
export function ExportMenu({ onExport, disabled, label = "Export", permission }: { onExport: (format: ExportFormat) => void; disabled?: boolean; label?: string; permission?: Permission }) {
  const allowed = useMay(permission);
  if (!allowed) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline-primary" size="lg" shape="pill" disabled={disabled}>
          <Upload aria-hidden />
          {label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {ITEMS.map((i) => (
          <DropdownMenuItem key={i.format} onSelect={() => onExport(i.format)}>
            <i.icon className="mr-2 h-4 w-4" aria-hidden />
            {i.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
