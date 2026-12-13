import { useRef } from "react";
import { CheckCircle2, FileText, RefreshCw, Upload, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { formatBytes } from "@/lib/format";

import { DOC_ACCEPT, DOC_MAX, DOCUMENT_SLOTS } from "./teacherDocuments";
import type { TeacherFormValues } from "./teacherFormSchema";

type Doc = TeacherFormValues["documents"][number];

/** The teacher's document slots as compact rows, for the assistant chat (same look as the admission chat's list). */
export function TeacherDocumentList({ docs, onChange }: { docs: Doc[]; onChange: (docs: Doc[]) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const target = useRef("");

  const take = (kind: string, file: File | undefined) => {
    if (!file) return;
    if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return void toast.error("Use a PDF, JPG or PNG file.");
    if (file.size > DOC_MAX) return void toast.error(`${file.name} is larger than ${formatBytes(DOC_MAX)}.`);
    const next = [...docs.filter((d) => d.kind !== kind), { kind, fileName: file.name, size: file.size, file }];
    onChange(next.sort((a, b) => DOCUMENT_SLOTS.indexOf(a.kind) - DOCUMENT_SLOTS.indexOf(b.kind)));
    toast.success(`${kind} added.`);
  };

  const browse = (kind: string) => {
    target.current = kind;
    inputRef.current?.click();
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={DOC_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          take(target.current || DOCUMENT_SLOTS[0], e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <div className="space-y-2">
        {DOCUMENT_SLOTS.map((kind) => {
          const doc = docs.find((d) => d.kind === kind);
          return doc ? (
            <div key={kind} className="flex items-center gap-3 rounded-tile border border-border bg-surface p-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-control bg-surface-muted text-fg-muted">
                <FileText className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate text-sm font-medium text-fg">
                  {kind}
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" aria-label="Uploaded" />
                </p>
                <p className="truncate text-xs text-fg-muted">
                  {doc.fileName} · {formatBytes(doc.size)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <IconButton icon={RefreshCw} label={`Replace ${kind}`} size="sm" onClick={() => browse(kind)} />
                <IconButton icon={X} label={`Remove ${kind}`} size="sm" onClick={() => onChange(docs.filter((d) => d.kind !== kind))} />
              </div>
            </div>
          ) : (
            <div key={kind} className="flex items-center gap-3 rounded-tile border border-dashed border-border bg-surface-muted/40 p-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-control bg-surface text-fg-muted">
                <FileText className="h-5 w-5" aria-hidden />
              </span>
              <p className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{kind}</p>
              <Button variant="outline" size="sm" shape="pill" onClick={() => browse(kind)}>
                <Upload aria-hidden />
                Upload
              </Button>
            </div>
          );
        })}
      </div>
    </>
  );
}
