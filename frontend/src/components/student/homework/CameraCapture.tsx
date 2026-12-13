/**
 * A live camera for photographing pages (back camera when there is one).
 * Falls back to the phone's own camera / file picker when the browser has
 * no camera access or the student says no. The frame and "fit the page"
 * hint are guides only; nothing is detected.
 */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { CameraOff, ImagePlus, Loader2, ScanLine } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type CameraState = "starting" | "live" | "denied" | "unsupported";

export interface CameraHandle {
  /** Takes a picture of what the camera sees now. */
  capture: () => Promise<File | null>;
  /** Opens the file picker (fallback). */
  pick: () => void;
}

export const CameraCapture = forwardRef<CameraHandle, { onFiles: (files: File[]) => void; onState?: (s: CameraState) => void; className?: string }>(function CameraCapture({ onFiles, onState, className }, ref) {
  const video = useRef<HTMLVideoElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [state, setState] = useState<CameraState>(() => (typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function" ? "starting" : "unsupported"));
  const [flash, setFlash] = useState(false);

  useEffect(() => onState?.(state), [state, onState]);

  useEffect(() => {
    if (state !== "starting") return;
    let live = true;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false })
      .then((s) => {
        if (!live) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play().catch(() => undefined);
        }
        setState("live");
      })
      .catch((e: unknown) => {
        if (!live) return;
        setState(e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError") ? "denied" : "unsupported");
      });
    return () => {
      live = false;
    };
  }, [state]);

  // Let the camera go when leaving.
  useEffect(
    () => () => {
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
    },
    [],
  );

  useImperativeHandle(ref, () => ({
    pick: () => input.current?.click(),
    capture: async () => {
      const v = video.current;
      if (state !== "live" || !v || !v.videoWidth) return null;
      const canvas = document.createElement("canvas");
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      canvas.getContext("2d")?.drawImage(v, 0, 0);
      setFlash(true);
      setTimeout(() => setFlash(false), 180);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.92));
      return blob ? new File([blob], `page-${Date.now()}.jpg`, { type: "image/jpeg" }) : null;
    },
  }));

  return (
    <div className={cn("relative overflow-hidden rounded-card bg-black", className)}>
      {/* The page guide sits over the live picture. */}
      <video ref={video} playsInline muted aria-label="Camera preview" className={cn("h-full w-full object-cover", state !== "live" && "hidden")} />
      {state === "live" && (
        <>
          <div aria-hidden className="pointer-events-none absolute inset-[8%] rounded-tile border-2 border-white/70 outline outline-[9999px] outline-black/25" />
          <span className="absolute left-1/2 top-4 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-pill bg-black/55 px-3 py-1.5 text-xs font-medium text-white backdrop-blur">
            <ScanLine aria-hidden className="h-3.5 w-3.5" /> Fit the whole page inside the frame
          </span>
          <div aria-hidden className={cn("pointer-events-none absolute inset-0 bg-white transition-opacity duration-fast", flash ? "opacity-70" : "opacity-0")} />
        </>
      )}
      {state === "starting" && (
        <p role="status" className="absolute inset-0 grid place-items-center text-sm text-white/80">
          <span className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" /> Starting the camera…
          </span>
        </p>
      )}
      {(state === "denied" || state === "unsupported") && (
        <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
          <CameraOff aria-hidden className="h-10 w-10 text-white/70" />
          <p className="max-w-xs text-base font-semibold">{state === "denied" ? "Camera access is off" : "The camera isn't available here"}</p>
          <p className="max-w-xs text-sm text-white/75">{state === "denied" ? "Allow the camera in your browser settings, or choose photos of your pages instead." : "Choose photos of your pages instead."}</p>
          <Button variant="secondary" size="lg" className="mt-1 rounded-pill" onClick={() => input.current?.click()}>
            <ImagePlus className="h-5 w-5" /> Choose photos
          </Button>
        </div>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []).filter((f) => f.type.startsWith("image/"));
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
    </div>
  );
});
