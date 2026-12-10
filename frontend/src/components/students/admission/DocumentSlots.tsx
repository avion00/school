import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Crop, Eye, FileText, RefreshCw, Upload, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { IconButton } from "@/components/ui/icon-button";
import { ImageEditor } from "@/components/ui/ImageEditor";
import { formatBytes } from "@/lib/format";
import { isImageFile } from "@/lib/imageTools";
import { cn } from "@/lib/utils";

import type { StudentFormValues } from "./studentFormSchema";

export type AdmissionDoc = StudentFormValues["documents"][number];

/** The profile photo doubles as the passport photo, so it isn't asked for again here. */
const DOCUMENT_SLOTS = ["Birth Certificate", "Transfer Certificate", "Previous Marksheet"];
const DOC_ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp";
/** PDFs are kept as they are; images may be bigger because they get compressed. */
const PDF_MAX = 5 * 1024 * 1024;
const IMAGE_MAX = 15 * 1024 * 1024;

/** An object URL for a file, revoked when it changes or unmounts. */
function usePreviewUrl(file: File | undefined | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setUrl(null);
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url;
}

const isImageDoc = (d: AdmissionDoc) => (d.file ? isImageFile(d.file) : /\.(jpe?g|png|webp)$/i.test(d.fileName));

/** Large preview of an uploaded document, with Edit / Replace. */
function PreviewDialog({ doc, onClose, onEdit, onReplace }: { doc: AdmissionDoc | null; onClose: () => void; onEdit: () => void; onReplace: () => void }) {
  const url = usePreviewUrl(doc?.file);
  const image = doc ? isImageDoc(doc) : false;
  return (
    <Dialog open={!!doc} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl gap-0 overflow-hidden rounded-card border-border bg-surface p-0">
        <div className="border-b border-border px-6 py-4 pr-12">
          <DialogTitle className="text-title">{doc?.kind}</DialogTitle>
          <DialogDescription className="mt-1 truncate text-sm text-fg-muted">
            {doc?.fileName} · {doc ? formatBytes(doc.size) : ""}
          </DialogDescription>
        </div>
        <div className="grid max-h-[65vh] min-h-64 place-items-center overflow-auto bg-surface-muted p-4">
          {!url ? (
            <p className="text-sm text-fg-muted">No preview: the file isn't on this device any more.</p>
          ) : image ? (
            <img src={url} alt={doc?.kind ?? ""} className="max-h-[60vh] w-auto rounded-tile shadow-card" />
          ) : (
            <iframe src={url} title={doc?.kind ?? "Document"} className="h-[60vh] w-full rounded-tile bg-surface" />
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-border px-5 py-4">
          {image && doc?.file && (
            <Button variant="outline" shape="pill" onClick={onEdit}>
              <Crop aria-hidden />
              Edit
            </Button>
          )}
          <Button variant="outline" shape="pill" onClick={onReplace}>
            <RefreshCw aria-hidden />
            Replace
          </Button>
          <Button shape="pill" onClick={onClose}>
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Thumb({ doc }: { doc: AdmissionDoc }) {
  const url = usePreviewUrl(isImageDoc(doc) ? doc.file : null);
  return url ? (
    <img src={url} alt="" className="h-12 w-12 shrink-0 rounded-control object-cover ring-1 ring-border" />
  ) : (
    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-control bg-info-soft text-info">
      <FileText className="h-6 w-6" aria-hidden />
    </span>
  );
}

/**
 * The admission document slots. Images open in the editor (crop, rotate)
 * and are saved compressed; PDFs are kept as they are. Uploaded files can be
 * previewed, edited, replaced or removed.
 * `grid`: the form's drop zones · `list`: compact rows (assistant chat).
 */
export function DocumentSlots({ docs, onChange, variant = "grid" }: { docs: AdmissionDoc[]; onChange: (docs: AdmissionDoc[]) => void; variant?: "grid" | "list" }) {
  const [editing, setEditing] = useState<{ kind: string; file: File } | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const target = useRef<string>("");

  const put = (doc: AdmissionDoc) => onChange([...docs.filter((d) => d.kind !== doc.kind), doc].sort((a, b) => DOCUMENT_SLOTS.indexOf(a.kind) - DOCUMENT_SLOTS.indexOf(b.kind)));
  const remove = (kind: string) => onChange(docs.filter((d) => d.kind !== kind));

  const take = (kind: string, file: File | undefined) => {
    if (!file) return;
    if (isImageFile(file)) {
      if (file.size > IMAGE_MAX) return void toast.error(`${file.name} is larger than ${formatBytes(IMAGE_MAX)}.`);
      setViewing(null);
      setEditing({ kind, file });
      return;
    }
    if (!/\.pdf$/i.test(file.name)) return void toast.error("Use a PDF, JPG or PNG file.");
    if (file.size > PDF_MAX) return void toast.error(`${file.name} is larger than ${formatBytes(PDF_MAX)}.`);
    put({ kind, fileName: file.name, size: file.size, file });
    toast.success(`${kind} added.`);
  };

  const browse = (kind: string) => {
    target.current = kind;
    inputRef.current?.click();
  };

  const viewed = docs.find((d) => d.kind === viewing) ?? null;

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
          take(target.current || DOCUMENT_SLOTS.find((k) => !docs.some((d) => d.kind === k)) || DOCUMENT_SLOTS[0], e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <ImageEditor
        open={!!editing}
        file={editing?.file ?? null}
        preset="document"
        onCancel={() => setEditing(null)}
        onDone={(r) => {
          if (!editing) return;
          URL.revokeObjectURL(r.url);
          const before = docs.find((d) => d.kind === editing.kind)?.originalSize ?? r.before;
          put({ kind: editing.kind, fileName: r.file.name, size: r.after, originalSize: before, file: r.file });
          setEditing(null);
          toast.success(`${editing.kind} added`, { description: `${formatBytes(before)} → ${formatBytes(r.after)}` });
        }}
      />
      <PreviewDialog
        doc={viewed}
        onClose={() => setViewing(null)}
        onEdit={() => viewed?.file && (setViewing(null), setEditing({ kind: viewed.kind, file: viewed.file }))}
        onReplace={() => {
          const kind = viewing ?? "";
          setViewing(null);
          browse(kind);
        }}
      />

      <div className={cn(variant === "grid" ? "grid gap-5 md:grid-cols-2" : "space-y-2")}>
        {DOCUMENT_SLOTS.map((kind) => {
          const doc = docs.find((d) => d.kind === kind);
          if (doc)
            return (
              <div key={kind} className={cn(variant === "grid" && "space-y-2")}>
                {variant === "grid" && <p className="text-sm font-medium text-fg">{kind}</p>}
                <div className="flex items-center gap-3 rounded-tile border border-border bg-surface p-3">
                  <button type="button" onClick={() => setViewing(kind)} className="shrink-0 rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60" aria-label={`Preview ${kind}`}>
                    <Thumb doc={doc} />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-sm font-medium text-fg">
                      {variant === "list" ? kind : doc.fileName}
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" aria-label="Uploaded" />
                    </p>
                    <p className="truncate text-xs text-fg-muted">
                      {formatBytes(doc.size)}
                      {doc.originalSize && doc.originalSize > doc.size ? ` · was ${formatBytes(doc.originalSize)}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <IconButton icon={Eye} label={`Preview ${kind}`} size="sm" onClick={() => setViewing(kind)} />
                    {isImageDoc(doc) && doc.file && <IconButton icon={Crop} label={`Edit ${kind}`} size="sm" onClick={() => setEditing({ kind, file: doc.file! })} />}
                    <IconButton icon={RefreshCw} label={`Replace ${kind}`} size="sm" onClick={() => browse(kind)} />
                    <IconButton icon={X} label={`Remove ${kind}`} size="sm" onClick={() => remove(kind)} />
                  </div>
                </div>
              </div>
            );
          return variant === "grid" ? (
            <div key={kind} className="space-y-2">
              <p className="text-sm font-medium text-fg">{kind}</p>
              <FileDropzone compact accept={DOC_ACCEPT} maxBytes={IMAGE_MAX} hint="PDF, JPG or PNG · images are optimised" onFiles={([f]) => take(kind, f)} onError={(m) => toast.error(m)} />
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
