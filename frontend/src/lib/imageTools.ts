/**
 * Image helpers for uploads: crop / rotate / zoom maths and compression to
 * a byte budget. A 5 MB phone photo becomes a ~100 KB profile picture that
 * still looks sharp, so uploads are quick and storage stays small.
 *
 * The maths is pure (tested); the canvas parts run in the browser only.
 */

export interface CropState {
  /** Quarter turns clockwise (0–3). */
  turns: number;
  flip: boolean;
  /** 1 = the image just covers the frame. */
  zoom: number;
  /** Image centre offset from the frame centre, in frame pixels. */
  x: number;
  y: number;
}

export const INITIAL_CROP: CropState = { turns: 0, flip: false, zoom: 1, x: 0, y: 0 };

export interface Size {
  w: number;
  h: number;
}

/** Image size after the rotation. */
export const turned = (img: Size, turns: number): Size => (turns % 2 ? { w: img.h, h: img.w } : img);

/** Scale (image px → frame px) at which the turned image just covers the frame. */
export function coverScale(img: Size, frame: Size, turns: number): number {
  const t = turned(img, turns);
  return Math.max(frame.w / t.w, frame.h / t.h);
}

/** Keeps the image covering the frame: limits the pan for the current zoom. */
export function clampOffset(state: CropState, img: Size, frame: Size): CropState {
  const t = turned(img, state.turns);
  const s = coverScale(img, frame, state.turns) * state.zoom;
  const mx = Math.max(0, (t.w * s - frame.w) / 2);
  const my = Math.max(0, (t.h * s - frame.h) / 2);
  return { ...state, x: Math.min(mx, Math.max(-mx, state.x)), y: Math.min(my, Math.max(-my, state.y)) };
}

/** Output size: the frame's aspect, longest side at most `maxSide`, never upscaled past the source. */
export function outputSize(frame: Size, img: Size, state: CropState, maxSide: number): Size {
  const s = coverScale(img, frame, state.turns) * state.zoom;
  // Source pixels visible across the frame.
  const srcW = frame.w / s;
  const srcH = frame.h / s;
  const k = Math.min(1, maxSide / Math.max(srcW, srcH));
  return { w: Math.max(1, Math.round(srcW * k)), h: Math.max(1, Math.round(srcH * k)) };
}

/* ── Browser-only ─────────────────────────────────────────────────────── */

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("This image couldn't be opened."));
    img.src = src;
  });
}

/** Draws the cropped, turned, zoomed image into a new canvas of `out` size. */
export function renderCrop(img: HTMLImageElement, frame: Size, state: CropState, out: Size): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = out.w;
  canvas.height = out.h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const k = out.w / frame.w;
  const s = coverScale({ w: img.naturalWidth, h: img.naturalHeight }, frame, state.turns) * state.zoom * k;
  ctx.fillStyle = "#fff"; // JPEG has no transparency
  ctx.fillRect(0, 0, out.w, out.h);
  ctx.imageSmoothingQuality = "high";
  ctx.translate(out.w / 2 + state.x * k, out.h / 2 + state.y * k);
  ctx.rotate((state.turns * Math.PI) / 2);
  ctx.scale(state.flip ? -s : s, s);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  return canvas;
}

const toBlob = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't save the image."))), "image/jpeg", quality));

/**
 * JPEG under `maxBytes` where possible: searches the quality first, then
 * shrinks the canvas if even low quality is too big.
 */
export async function compressCanvas(canvas: HTMLCanvasElement, maxBytes: number): Promise<Blob> {
  let c = canvas;
  for (let pass = 0; pass < 4; pass++) {
    let lo = 0.45;
    let hi = 0.92;
    let best = await toBlob(c, hi);
    if (best.size <= maxBytes) return best;
    for (let i = 0; i < 6; i++) {
      const q = (lo + hi) / 2;
      const b = await toBlob(c, q);
      if (b.size <= maxBytes) [best, lo] = [b, q];
      else hi = q;
    }
    if (best.size <= maxBytes) return best;
    // Still too big at the lowest quality: scale down and try again.
    const next = document.createElement("canvas");
    next.width = Math.round(c.width * 0.8);
    next.height = Math.round(c.height * 0.8);
    next.getContext("2d")?.drawImage(c, 0, 0, next.width, next.height);
    c = next;
    if (pass === 3) return toBlob(c, lo);
  }
  return toBlob(c, 0.6);
}

export const jpegName = (name: string) => `${name.replace(/\.[^.]+$/, "") || "image"}.jpg`;

export const isImageFile = (f: File) => /^image\/(jpeg|png|webp)$/.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name);
