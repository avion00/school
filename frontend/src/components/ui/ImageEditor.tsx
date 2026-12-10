import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { FlipHorizontal2, RotateCcw, RotateCw, Sparkles, Undo2, ZoomIn, ZoomOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { formatBytes } from "@/lib/format";
import {
  clampOffset,
  compressCanvas,
  coverScale,
  INITIAL_CROP,
  jpegName,
  loadImage,
  outputSize,
  renderCrop,
  turned,
  type CropState,
  type Size,
} from "@/lib/imageTools";
import { cn } from "@/lib/utils";

export type ImagePreset = "photo" | "document";

export interface EditedImage {
  file: File;
  url: string;
  /** Bytes before and after. */
  before: number;
  after: number;
}

const PRESETS = {
  photo: { title: "Edit photo", maxSide: 512, maxBytes: 100 * 1024, note: "Saved as a 512 px square, under 100 KB." },
  document: { title: "Edit document", maxSide: 1800, maxBytes: 400 * 1024, note: "Saved sharp enough to read, under 400 KB." },
} as const;

type Aspect = "original" | "a4" | "square";
const ASPECTS: { id: Aspect; label: string }[] = [
  { id: "original", label: "Original" },
  { id: "a4", label: "A4" },
  { id: "square", label: "Square" },
];

const STAGE = { w: 520, h: 380 };
const MAX_ZOOM = 4;

/** Largest frame of the given aspect (w/h) that fits the stage with a margin. */
function frameFor(aspect: number, stage: Size): Size {
  const box = { w: stage.w - 48, h: stage.h - 48 };
  return aspect > box.w / box.h ? { w: box.w, h: Math.round(box.w / aspect) } : { w: Math.round(box.h * aspect), h: box.h };
}

/**
 * Crop, rotate, flip and zoom an image, then save it compressed to the
 * preset's budget (profile photo ~100 KB, documents ~400 KB). Drag to move,
 * scroll or use the slider to zoom, arrow keys to nudge.
 */
export function ImageEditor({
  open,
  file,
  preset,
  onCancel,
  onDone,
}: {
  open: boolean;
  file: File | null;
  preset: ImagePreset;
  onCancel: () => void;
  onDone: (result: EditedImage) => void;
}) {
  const cfg = PRESETS[preset];
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<CropState>(INITIAL_CROP);
  const [aspect, setAspect] = useState<Aspect>(preset === "photo" ? "square" : "original");
  const [saving, setSaving] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Size>(STAGE);
  const drag = useRef<{ x: number; y: number; sx: number; sy: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  // Load the picked file.
  useEffect(() => {
    if (!open || !file) return;
    const url = URL.createObjectURL(file);
    let live = true;
    setImg(null);
    setError(null);
    setState(INITIAL_CROP);
    setAspect(preset === "photo" ? "square" : "original");
    loadImage(url)
      .then((i) => live && setImg(i))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
      URL.revokeObjectURL(url);
    };
  }, [open, file, preset]);

  // Fit the stage to the dialog width (phones).
  useEffect(() => {
    if (!open) return;
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setStage({ w: Math.round(e.contentRect.width), h: Math.min(STAGE.h, Math.round(e.contentRect.width * 0.75)) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, img]);

  const size: Size | null = img ? { w: img.naturalWidth, h: img.naturalHeight } : null;
  const frame = useMemo(() => {
    if (!size) return { w: 300, h: 300 };
    const t = turned(size, state.turns);
    const ratio = aspect === "square" ? 1 : aspect === "a4" ? 1 / Math.SQRT2 : t.w / t.h;
    return frameFor(ratio, stage);
  }, [size?.w, size?.h, state.turns, aspect, stage]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (next: Partial<CropState>) => size && setState((s) => clampOffset({ ...s, ...next }, size, frame));
  // Re-clamp when the frame changes shape.
  useEffect(() => {
    if (size) setState((s) => clampOffset(s, size, frame));
  }, [frame]); // eslint-disable-line react-hooks/exhaustive-deps

  const scale = size ? coverScale(size, frame, state.turns) * state.zoom : 1;
  const out = size ? outputSize(frame, size, state, cfg.maxSide) : null;

  const onPointerDown = (e: ReactPointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, sx: state.x, sy: state.y };
    setDragging(true);
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    update({ x: d.sx + e.clientX - d.x, y: d.sy + e.clientY - d.y });
  };
  const endDrag = () => {
    drag.current = null;
    setDragging(false);
  };

  const save = async () => {
    if (!img || !file || !size || !out) return;
    setSaving(true);
    try {
      const canvas = renderCrop(img, frame, state, out);
      const blob = await compressCanvas(canvas, cfg.maxBytes);
      const edited = new File([blob], jpegName(file.name), { type: "image/jpeg", lastModified: Date.now() });
      onDone({ file: edited, url: URL.createObjectURL(edited), before: file.size, after: edited.size });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save the image.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onCancel()}>
      <DialogContent className="max-w-2xl gap-0 overflow-hidden rounded-card border-border bg-surface p-0">
        <div className="border-b border-border px-6 py-4 pr-12">
          <DialogTitle className="text-title">{cfg.title}</DialogTitle>
          <DialogDescription className="mt-1 text-sm text-fg-muted">Drag to position, zoom to fit. {cfg.note}</DialogDescription>
        </div>

        <div className="space-y-4 p-5">
          <div
            ref={stageRef}
            className="relative w-full cursor-grab touch-none select-none active:cursor-grabbing overflow-hidden rounded-tile bg-surface-muted outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            style={{ height: stage.h }}
            tabIndex={0}
            role="application"
            aria-label="Image crop area. Drag or use arrow keys to move, plus and minus to zoom."
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onWheel={(e) => update({ zoom: Math.min(MAX_ZOOM, Math.max(1, state.zoom - e.deltaY * 0.0015)) })}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 20 : 5;
              const moves: Record<string, Partial<CropState>> = {
                ArrowLeft: { x: state.x - step },
                ArrowRight: { x: state.x + step },
                ArrowUp: { y: state.y - step },
                ArrowDown: { y: state.y + step },
                "+": { zoom: Math.min(MAX_ZOOM, state.zoom + 0.1) },
                "=": { zoom: Math.min(MAX_ZOOM, state.zoom + 0.1) },
                "-": { zoom: Math.max(1, state.zoom - 0.1) },
              };
              if (moves[e.key]) {
                e.preventDefault();
                update(moves[e.key]);
              }
            }}
          >
            {error ? (
              <p className="grid h-full place-items-center px-6 text-center text-sm text-danger">{error}</p>
            ) : !img ? (
              <div className="grid h-full place-items-center">
                <span className="h-8 w-8 animate-spin rounded-pill border-2 border-primary/30 border-t-primary" aria-label="Loading image" />
              </div>
            ) : (
              <>
                <img
                  src={img.src}
                  alt=""
                  draggable={false}
                  className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
                  style={{
                    width: size!.w,
                    height: size!.h,
                    transform: `translate(-50%, -50%) translate(${state.x}px, ${state.y}px) rotate(${state.turns * 90}deg) scale(${state.flip ? -scale : scale}, ${scale})`,
                    transition: dragging ? "none" : "transform 160ms cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                />
                {/* The frame: everything outside it is dimmed. */}
                <div
                  aria-hidden
                  className={cn(
                    "pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 shadow-[0_0_0_9999px_rgb(0_0_0/0.5)] ring-2 ring-primary-foreground/90 transition-[width,height] duration-normal ease-out",
                    preset === "photo" ? "rounded-pill" : "rounded-sm",
                  )}
                  style={{ width: frame.w, height: frame.h }}
                >
                  {/* Rule-of-thirds guides */}
                  <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-40">
                    {Array.from({ length: 9 }, (_, i) => (
                      <span key={i} className="border-[0.5px] border-primary-foreground/60" />
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1">
              <IconButton icon={RotateCcw} label="Rotate left" variant="outline" size="sm" disabled={!img} onClick={() => update({ turns: (state.turns + 3) % 4, x: 0, y: 0 })} />
              <IconButton icon={RotateCw} label="Rotate right" variant="outline" size="sm" disabled={!img} onClick={() => update({ turns: (state.turns + 1) % 4, x: 0, y: 0 })} />
              <IconButton icon={FlipHorizontal2} label="Flip" variant="outline" size="sm" disabled={!img} onClick={() => update({ flip: !state.flip })} />
              <IconButton icon={Undo2} label="Reset" variant="outline" size="sm" disabled={!img} onClick={() => setState(INITIAL_CROP)} />
            </div>
            <label className="flex min-w-[10rem] flex-1 items-center gap-2">
              <span className="sr-only">Zoom</span>
              <ZoomOut className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden />
              <input
                type="range"
                min={1}
                max={MAX_ZOOM}
                step={0.01}
                value={state.zoom}
                disabled={!img}
                onChange={(e) => update({ zoom: Number(e.target.value) })}
                className="w-full accent-primary"
              />
              <ZoomIn className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden />
            </label>
            {preset === "document" && (
              <div className="flex rounded-pill bg-surface-muted p-1" role="radiogroup" aria-label="Crop shape">
                {ASPECTS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    role="radio"
                    aria-checked={aspect === a.id}
                    onClick={() => setAspect(a.id)}
                    className={cn(
                      "rounded-pill px-3 py-1 text-xs font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                      aspect === a.id ? "bg-surface text-fg shadow-sm" : "text-fg-muted hover:text-fg",
                    )}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-border px-5 py-4 sm:flex-row sm:items-center">
          <p className="flex min-w-0 flex-1 items-center gap-2 text-xs text-fg-muted">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
            <span className="truncate">
              {file && size ? `${formatBytes(file.size)} · ${size.w}×${size.h}` : "Loading…"}
              {out && ` → ${out.w}×${out.h}, under ${formatBytes(cfg.maxBytes)}`}
            </span>
          </p>
          <div className="flex gap-2">
            <Button variant="outline" shape="pill" onClick={onCancel} disabled={saving}>
              Cancel
            </Button>
            <Button shape="pill" onClick={() => void save()} loading={saving} disabled={!img}>
              {preset === "photo" ? "Use photo" : "Use image"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
