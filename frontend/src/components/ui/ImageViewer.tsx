import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, Download, X, ZoomIn, ZoomOut } from "lucide-react";

import { DURATION, EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface ViewerImage {
  src: string;
  /** Read out and shown under the picture ("Page 2"). */
  alt: string;
  caption?: string;
  /** Offer a download with this file name. */
  downloadName?: string;
}

const MAX_ZOOM = 4;
const SWIPE = 60;

/**
 * Full-screen image viewer: zoom (buttons, wheel, double-click, + / −), drag
 * to pan when zoomed, swipe or ← / → between images, Esc to close. Used for
 * homework pages; works for any list of pictures.
 */
export function ImageViewer({
  images,
  index,
  open,
  onOpenChange,
  onIndexChange,
}: {
  images: ViewerImage[];
  index: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onIndexChange: (index: number) => void;
}) {
  const reduce = useReducedMotion();
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; px: number; py: number; moved: boolean } | null>(null);
  const [dir, setDir] = useState(0);
  const [panning, setPanning] = useState(false);
  const img = images[index];
  const many = images.length > 1;

  // A new picture starts unzoomed.
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [index, open]);

  const go = (by: number) => {
    if (!many) return;
    setDir(by);
    onIndexChange((index + by + images.length) % images.length);
  };
  const zoomBy = (f: number) => {
    setZoom((z) => {
      const next = Math.min(MAX_ZOOM, Math.max(1, Math.round(z * f * 100) / 100));
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const down = (e: ReactPointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y, moved: false };
    setPanning(zoom > 1);
  };
  const move = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
    if (zoom > 1) setPan({ x: d.px + dx, y: d.py + dy });
  };
  const up = (e: ReactPointerEvent) => {
    const d = drag.current;
    drag.current = null;
    setPanning(false);
    if (!d || zoom > 1) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > SWIPE) go(dx < 0 ? 1 : -1);
  };

  const control = "grid h-11 w-11 place-items-center rounded-pill bg-black/45 text-white backdrop-blur transition-colors duration-fast hover:bg-black/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 disabled:opacity-40";

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/90 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className="fixed inset-0 z-50 flex flex-col outline-none"
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") go(1);
            else if (e.key === "ArrowLeft") go(-1);
            else if (e.key === "+" || e.key === "=") zoomBy(1.5);
            else if (e.key === "-") zoomBy(1 / 1.5);
            else return;
            e.preventDefault();
          }}
        >
          <DialogPrimitive.Title className="sr-only">{img?.alt ?? "Image"}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">Use the arrow keys to move between pictures, plus and minus to zoom, Escape to close.</DialogPrimitive.Description>

          <div className="flex items-center justify-between gap-3 p-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] text-white">
            <p className="min-w-0 truncate pl-2 text-sm font-medium" aria-live="polite">
              {img?.caption ?? img?.alt}
              {many && <span className="ml-2 text-white/70 tabular-nums">{index + 1} / {images.length}</span>}
            </p>
            <div className="flex items-center gap-2">
              <button type="button" className={control} aria-label="Zoom out" disabled={zoom <= 1} onClick={() => zoomBy(1 / 1.5)}>
                <ZoomOut className="h-5 w-5" />
              </button>
              <button type="button" className={control} aria-label="Zoom in" disabled={zoom >= MAX_ZOOM} onClick={() => zoomBy(1.5)}>
                <ZoomIn className="h-5 w-5" />
              </button>
              {img?.downloadName && (
                <a href={img.src} download={img.downloadName} className={control} aria-label={`Download ${img.downloadName}`}>
                  <Download className="h-5 w-5" />
                </a>
              )}
              <DialogPrimitive.Close className={control} aria-label="Close">
                <X className="h-5 w-5" />
              </DialogPrimitive.Close>
            </div>
          </div>

          <div
            className={cn("relative min-h-0 flex-1 touch-none select-none overflow-hidden", zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in")}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={() => {
              drag.current = null;
              setPanning(false);
            }}
            onDoubleClick={() => (zoom > 1 ? (setZoom(1), setPan({ x: 0, y: 0 })) : setZoom(2))}
            onWheel={(e) => zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15)}
          >
            <AnimatePresence initial={false} custom={dir} mode="popLayout">
              {img && (
                <motion.div
                  key={img.src + index}
                  custom={dir}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, x: dir * 80 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, x: dir * -80 }}
                  transition={{ duration: DURATION.normal, ease: EASE_OUT }}
                  className="absolute inset-0 grid place-items-center p-4"
                >
                  <img
                    src={img.src}
                    alt={img.alt}
                    draggable={false}
                    className={cn("max-h-full max-w-full rounded-tile object-contain", !panning && "transition-transform duration-fast ease-out")}
                    style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {many && (
            <>
              <button type="button" aria-label="Previous picture" onClick={() => go(-1)} className={cn(control, "absolute left-3 top-1/2 -translate-y-1/2")}>
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button type="button" aria-label="Next picture" onClick={() => go(1)} className={cn(control, "absolute right-3 top-1/2 -translate-y-1/2")}>
                <ChevronRight className="h-6 w-6" />
              </button>
              <div className="flex justify-center gap-2 p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
                {images.map((x, i) => (
                  <button
                    key={x.src + i}
                    type="button"
                    aria-label={`Show ${x.alt}`}
                    aria-current={i === index}
                    onClick={() => {
                      setDir(i > index ? 1 : -1);
                      onIndexChange(i);
                    }}
                    className={cn("h-14 w-11 overflow-hidden rounded-control border-2 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80", i === index ? "border-white opacity-100" : "border-transparent opacity-50 hover:opacity-80")}
                  >
                    <img src={x.src} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            </>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
