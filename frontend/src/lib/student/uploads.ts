/**
 * Homework uploads on the device: photos are shrunk to JPEG under the size
 * limit before they "upload" (mock storage keeps a data URL), other files are
 * checked against the limit and kept as they are.
 */
import { formatBytes } from "@/lib/format/number";
import { compressCanvas, isImageFile, jpegName, loadImage } from "@/lib/imageTools";
import { samplePdfBlob } from "@/lib/samplePdf";
import type { HomeworkFile } from "@/types/homework";

/** Longest side of a homework photo: plenty for a page of handwriting. */
const MAX_SIDE = 1800;

const newId = () => `f-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("This file couldn't be read."));
    r.readAsDataURL(blob);
  });
}

/** A photo, compressed to JPEG under `maxBytes`. */
export async function compressPhoto(file: File, maxBytes: number): Promise<HomeworkFile> {
  const src = URL.createObjectURL(file);
  try {
    const img = await loadImage(src);
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This photo couldn't be processed.");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await compressCanvas(canvas, maxBytes);
    return { id: newId(), name: jpegName(file.name), type: "image/jpeg", size: blob.size, url: await readAsDataUrl(blob) };
  } finally {
    URL.revokeObjectURL(src);
  }
}

/** Any file: refused over the limit. */
export async function keepFile(file: File, maxBytes: number): Promise<HomeworkFile> {
  if (file.size > maxBytes) throw new Error(`${file.name} is larger than ${Math.round(maxBytes / 1024 / 1024)} MB.`);
  if (isImageFile(file)) return compressPhoto(file, maxBytes);
  return { id: newId(), name: file.name, type: file.type || "application/octet-stream", size: file.size, url: await readAsDataUrl(file) };
}

export const isImage = (f: Pick<HomeworkFile, "type">) => f.type.startsWith("image/");

/** Open or download a file. Demo files without stored bytes open as a sample PDF. */
export function openFile(f: HomeworkFile, download = false) {
  const url = f.url ?? URL.createObjectURL(samplePdfBlob(f.name));
  const a = document.createElement("a");
  a.href = url;
  if (download) a.download = f.name;
  else a.target = "_blank";
  a.rel = "noopener";
  a.click();
  if (!f.url) setTimeout(() => URL.revokeObjectURL(url), 30_000);
}


/** A photo that has already been cropped and compressed (ImageEditor): kept as it is. */
export async function keepEditedPhoto(file: File): Promise<HomeworkFile> {
  return { id: newId(), name: jpegName(file.name), type: file.type || "image/jpeg", size: file.size, url: await readAsDataUrl(file) };
}

/** "2 pages · 1.8 MB" */
export function pagesSummary(files: Pick<HomeworkFile, "size">[]) {
  const size = files.reduce((n, f) => n + f.size, 0);
  return `${files.length} ${files.length === 1 ? "page" : "pages"} · ${formatBytes(size)}`;
}
