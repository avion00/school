/**
 * Homework photos: pick or take pages, crop / rotate / compress each one in
 * the shared ImageEditor, then order them in a strip (drag, or the arrow
 * keys on a page's handle), preview them full size, remove them.
 */
import { useEffect, useRef, useState } from "react";
import { Reorder, useReducedMotion } from "framer-motion";
import { Camera, GripVertical, ImagePlus, Loader2, Upload, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ImageEditor } from "@/components/ui/ImageEditor";
import { ImageViewer } from "@/components/ui/ImageViewer";
import { useUploadLimits } from "@/hooks/useUploadLimits";
import { formatBytes } from "@/lib/format/number";
import { uploadMaxBytes } from "@/lib/settings/platform/ops";
import { keepEditedPhoto, pagesSummary } from "@/lib/student/uploads";
import { cn } from "@/lib/utils";
import type { HomeworkFile } from "@/types/homework";

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

/** Pages in order: drag to reorder, or focus a handle and use ← / →. */
export function PageStrip({ files, onChange, readOnly, className }: { files: HomeworkFile[]; onChange?: (files: HomeworkFile[]) => void; readOnly?: boolean; className?: string }) {
  const reduce = useReducedMotion();
  const [view, setView] = useState<number | null>(null);
  const [said, setSaid] = useState("");
  if (!files.length) return null;

  const viewer = (
    <ImageViewer
      open={view !== null}
      onOpenChange={(o) => !o && setView(null)}
      index={view ?? 0}
      onIndexChange={setView}
      images={files.filter((f) => f.url).map((f, i) => ({ src: f.url!, alt: `Page ${i + 1}` }))}
    />
  );
  const thumb = (f: HomeworkFile, i: number) => (
    <button type="button" onClick={() => setView(i)} aria-label={`Preview page ${i + 1}`} className={cn("relative block min-w-0 flex-1 overflow-hidden rounded-control", focusRing)}>
      {f.url ? <img src={f.url} alt="" draggable={false} className="aspect-[3/4] w-full object-cover" /> : <span className="grid aspect-[3/4] w-full place-items-center bg-muted text-fg-muted"><ImagePlus className="h-6 w-6" /></span>}
      <span className="absolute bottom-1 left-1 rounded-pill bg-black/55 px-2 py-0.5 text-2xs font-semibold text-white">{i + 1}</span>
    </button>
  );

  if (readOnly || !onChange)
    return (
      <div className={cn("space-y-2", className)}>
        <ol className="flex gap-3 overflow-x-auto pb-2 [scrollbar-width:thin]" aria-label="Your pages">
          {files.map((f, i) => (
            <li key={f.id} className="flex w-28 shrink-0 rounded-tile border border-border/60 bg-surface-muted p-1.5 sm:w-32">
              {thumb(f, i)}
            </li>
          ))}
        </ol>
        <p className="text-sm text-fg-muted">{pagesSummary(files)}</p>
        {viewer}
      </div>
    );

  const move = (i: number, by: number) => {
    const j = i + by;
    if (j < 0 || j >= files.length) return;
    const next = [...files];
    const [x] = next.splice(i, 1);
    next.splice(j, 0, x);
    onChange(next);
    setSaid(`Page ${i + 1} moved to position ${j + 1}.`);
  };
  const remove = (i: number) => {
    onChange(files.filter((_, k) => k !== i));
    setSaid(`Page ${i + 1} removed.`);
  };

  return (
    <div className={cn("space-y-2", className)}>
      <Reorder.Group axis="x" values={files} onReorder={onChange} className="flex gap-3 overflow-x-auto pb-2 [scrollbar-width:thin]" aria-label="Your pages, in order">
        {files.map((f, i) => (
          <Reorder.Item key={f.id} value={f} layout={reduce ? undefined : true} className="relative flex w-36 shrink-0 items-stretch gap-1 rounded-tile border border-border/60 bg-surface-muted p-1.5 sm:w-44">
            <button
              type="button"
              aria-label={`Move page ${i + 1}. Use the left and right arrow keys.`}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft" || e.key === "ArrowUp") move(i, -1);
                else if (e.key === "ArrowRight" || e.key === "ArrowDown") move(i, 1);
                else return;
                e.preventDefault();
              }}
              className={cn("grid w-5 shrink-0 cursor-grab place-items-center rounded-control text-fg-muted hover:text-fg active:cursor-grabbing", focusRing)}
            >
              <GripVertical className="h-4 w-4" />
            </button>
            {thumb(f, i)}
            <button type="button" onClick={() => remove(i)} aria-label={`Remove page ${i + 1}`} className={cn("absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-pill bg-surface text-fg shadow-card hover:text-danger", focusRing)}>
              <X className="h-4 w-4" />
            </button>
          </Reorder.Item>
        ))}
      </Reorder.Group>
      <p className="text-center text-sm text-fg-muted">{pagesSummary(files)}</p>
      <p className="sr-only" aria-live="polite">
        {said}
      </p>
      {viewer}
    </div>
  );
}

/**
 * The photo answer: a dashed area with Take photo and Upload, every picture
 * cropped and compressed before it is added. `onTakePhoto` replaces the
 * built-in camera input (phones open the full-screen camera flow).
 */
export function PhotoPicker({
  files,
  onChange,
  busy,
  setBusy,
  onError,
  onTakePhoto,
  large,
}: {
  files: HomeworkFile[];
  onChange: (files: HomeworkFile[]) => void;
  busy: boolean;
  setBusy: (b: boolean) => void;
  onError: (m: string) => void;
  onTakePhoto?: () => void;
  large?: boolean;
}) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const limits = useUploadLimits();
  const max = uploadMaxBytes("image", 2 * 1024 * 1024, limits);
  const [queue, setQueue] = useState<File[]>([]);
  const editing = queue[0] ?? null;
  // The pages so far, kept current while several pictures go through the editor one by one.
  const latest = useRef(files);
  useEffect(() => {
    latest.current = files;
  }, [files]);

  const pick = (list: FileList | null) => {
    const picked = Array.from(list ?? []).filter((f) => f.type.startsWith("image/"));
    if (camera.current) camera.current.value = "";
    if (gallery.current) gallery.current.value = "";
    if (!picked.length) return;
    const tooBig = picked.find((f) => f.size > 40 * 1024 * 1024);
    if (tooBig) return onError(`${tooBig.name} is too large to open.`);
    setQueue((q) => [...q, ...picked]);
  };
  const next = () => setQueue((q) => q.slice(1));

  return (
    <div className="space-y-4">
      <div className="rounded-card border-2 border-dashed border-primary/40 bg-primary-soft/30 px-4 py-6 text-center">
        <Camera aria-hidden className="mx-auto h-8 w-8 text-primary" />
        <p className="mt-2 text-base font-medium text-fg">{files.length ? "Add another page" : "Take a photo or upload pages"}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <Button variant="primary" size={large ? "xl" : "lg"} className="rounded-pill px-6" onClick={() => (onTakePhoto ? onTakePhoto() : camera.current?.click())} disabled={busy}>
            <Camera className="h-5 w-5" /> Take photo
          </Button>
          <Button variant="outline-primary" size={large ? "xl" : "lg"} className="rounded-pill px-6" onClick={() => gallery.current?.click()} disabled={busy}>
            <Upload className="h-5 w-5" /> Upload
          </Button>
        </div>
        <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => pick(e.target.files)} />
        <input ref={gallery} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => pick(e.target.files)} />
        <p className="mt-3 text-xs text-fg-muted">Each page is cropped and made smaller before it is sent (under {formatBytes(max)}).</p>
      </div>
      {busy && (
        <p role="status" className="flex items-center justify-center gap-2 text-sm text-fg-muted">
          <Loader2 className="h-4 w-4 animate-spin" /> Saving the page…
        </p>
      )}
      <PageStrip files={files} onChange={onChange} />
      <ImageEditor
        open={!!editing}
        file={editing}
        preset="document"
        onCancel={next}
        onDone={(r) => {
          setBusy(true);
          keepEditedPhoto(r.file)
            .then((f) => {
              latest.current = [...latest.current, f];
              onChange(latest.current);
            })
            .catch((e: unknown) => onError(e instanceof Error ? e.message : "This photo couldn't be added."))
            .finally(() => {
              URL.revokeObjectURL(r.url);
              setBusy(false);
              next();
            });
        }}
      />
    </div>
  );
}
