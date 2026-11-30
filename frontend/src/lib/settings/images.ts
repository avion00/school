/**
 * Pictures chosen in Settings (logo, photo, signature): read, scale down so
 * they store small, and find a logo's main colour.
 */
import { hslToHex } from "@/theme/color";

const ACCEPTED = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];
export const IMAGE_MAX_MB = 3;

const readDataUrl = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Couldn't read that file."));
    reader.readAsDataURL(file);
  });

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("That file isn't a picture we can show."));
    image.src = src;
  });

/** A picture as a data URL, at most `maxSize` pixels on its long side. */
export async function readImage(file: File, maxSize = 512): Promise<string> {
  if (!ACCEPTED.includes(file.type)) throw new Error("Use a PNG, JPG, WebP or SVG picture.");
  if (file.size > IMAGE_MAX_MB * 1024 * 1024) throw new Error(`Pictures must be smaller than ${IMAGE_MAX_MB} MB.`);
  const original = await readDataUrl(file);
  if (file.type === "image/svg+xml") return original;
  const image = await loadImage(original);
  const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) return original;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  // Photos stay small as JPEG; anything that may be transparent stays PNG.
  return file.type === "image/jpeg" ? canvas.toDataURL("image/jpeg", 0.85) : canvas.toDataURL("image/png");
}

/**
 * The strongest colour among RGBA pixels, ignoring transparent, near-white,
 * near-black and grey ones; null when the picture has no real colour.
 */
export function dominantColor(pixels: ArrayLike<number>): string | null {
  const buckets = new Map<number, { weight: number; h: number; s: number; l: number }>();
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 200) continue;
    const [r, g, b] = [pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    if (l > 0.9 || l < 0.08 || d < 0.15) continue;
    const s = d / (1 - Math.abs(2 * l - 1));
    let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    const key = Math.round(h / 15);
    const bucket = buckets.get(key) ?? { weight: 0, h: 0, s: 0, l: 0 };
    const weight = s;
    buckets.set(key, { weight: bucket.weight + weight, h: bucket.h + h * weight, s: bucket.s + s * weight, l: bucket.l + l * weight });
  }
  const best = [...buckets.values()].sort((a, b) => b.weight - a.weight)[0];
  return best ? hslToHex({ h: best.h / best.weight, s: (best.s / best.weight) * 100, l: (best.l / best.weight) * 100 }) : null;
}

/** The main colour of an uploaded logo (a suggestion for the theme). */
export async function colorFromImage(src: string): Promise<string | null> {
  const image = await loadImage(src);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.drawImage(image, 0, 0, 64, 64);
  try {
    return dominantColor(context.getImageData(0, 0, 64, 64).data);
  } catch {
    return null; // a picture from another site can't be read
  }
}
