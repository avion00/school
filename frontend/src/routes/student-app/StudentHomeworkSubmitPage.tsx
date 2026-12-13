/**
 * Student app › submit with the camera (`/student/homework/:id/submit`, image 5).
 *
 * Full screen on phones: the live camera with a page guide, Retake / shutter /
 * Done, the pages so far with "+ Add page", then a review step (reorder, note)
 * and "Submit n pages". Every capture goes through the crop step and is
 * compressed. Without camera access it falls back to choosing photos. On
 * wide screens this route opens the detail page's submit panel instead.
 */
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Plus, RotateCcw, WifiOff, X } from "lucide-react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { SubmitSuccess } from "@/components/student/HomeworkSubmit";
import { CameraCapture, type CameraHandle, type CameraState } from "@/components/student/homework/CameraCapture";
import { PageStrip } from "@/components/student/homework/PhotoPages";
import { Button } from "@/components/ui/button";
import { ImageEditor } from "@/components/ui/ImageEditor";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useHomeworkComposer, type SendOutcome } from "@/hooks/student/useHomeworkComposer";
import { useHomework } from "@/hooks/student/useStudentHomework";
import { useFormat } from "@/hooks/useFormat";
import { useOnline } from "@/hooks/useOnline";
import { daysUntil } from "@/lib/student/homework";
import { keepEditedPhoto } from "@/lib/student/uploads";
import { cn } from "@/lib/utils";
import { schoolNow } from "@/services/clock";
import type { MyHomework } from "@/types/homework";

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";
const wide = () => typeof window !== "undefined" && window.matchMedia?.("(min-width: 1024px) and (pointer: fine)").matches;

export function StudentHomeworkSubmitPage() {
  const { id = "" } = useParams();
  const q = useHomework(id);
  const item = q.data ?? null;
  const [desktop] = useState(wide);

  if (desktop) return <Navigate to={`/student/homework/${id}#your-submission`} replace />;
  if (q.isLoading && !item)
    return (
      <div aria-busy="true" aria-label="Loading" className="fixed inset-0 z-50 space-y-3 bg-surface p-4">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-[60vh] w-full rounded-card" />
      </div>
    );
  if (!item) return <Navigate to="/student/homework" replace />;
  if (item.homework.submissionType !== "photo" || !item.canSubmit) return <Navigate to={`/student/homework/${id}`} replace />;
  return <Flow item={item} />;
}

function Flow({ item }: { item: MyHomework }) {
  const format = useFormat();
  const online = useOnline();
  const navigate = useNavigate();
  const hw = item.homework;
  const composer = useHomeworkComposer(item);
  const camera = useRef<CameraHandle>(null);
  const [step, setStep] = useState<"camera" | "review">(composer.value.files.length ? "review" : "camera");
  const [cam, setCam] = useState<CameraState>("starting");
  const [queue, setQueue] = useState<File[]>([]);
  const [done, setDone] = useState<SendOutcome | null>(null);
  const pages = composer.value.files;
  const latest = useRef(composer.value);
  useEffect(() => {
    latest.current = composer.value;
  }, [composer.value]);

  const d = daysUntil(hw.dueAt, schoolNow());
  const dueText = d === 0 ? `Due today ${format.time(hw.dueAt)}` : d === 1 ? `Due tomorrow ${format.time(hw.dueAt)}` : d < 0 ? "Late" : `Due ${format.date(hw.dueAt, { style: "weekdayDay" })}`;

  const shoot = async () => {
    const f = await camera.current?.capture();
    if (f) setQueue((q) => [...q, f]);
  };
  const retake = () => {
    if (!pages.length) return;
    composer.change({ ...composer.value, files: pages.slice(0, -1) });
    toast("Last page removed. Take it again.");
  };
  const submit = () => composer.send((o) => setDone(o));

  if (done)
    return (
      <Screen title={hw.title} subtitle={item.subject.name} onClose={() => navigate("/student/homework")}>
        <div className="flex flex-1 flex-col justify-center gap-6 p-5">
          <SubmitSuccess late={done.late} queued={done.queued} />
          <Button asChild variant="primary" size="xl" className="h-14 rounded-pill">
            <Link to="/student/homework">Back to homework</Link>
          </Button>
          <Button asChild variant="ghost" size="lg" className="rounded-pill">
            <Link to={`/student/homework/${hw.id}`}>See what you sent</Link>
          </Button>
        </div>
      </Screen>
    );

  return (
    <Screen title={hw.title} subtitle={`${item.subject.name} · ${dueText}`} onClose={() => navigate(`/student/homework/${hw.id}`)}>
      {step === "camera" ? (
        <>
          <CameraCapture ref={camera} onState={setCam} onFiles={(fs) => setQueue((q) => [...q, ...fs])} className="mx-4 min-h-0 flex-1" />
          {/* Pages so far, with "+ Add page" while the camera is open. */}
          <div className="flex items-center gap-2 overflow-x-auto px-4 py-3 [scrollbar-width:none]" aria-label="Pages so far">
            {pages.map((f, i) => (
              <span key={f.id} className="relative h-16 w-12 shrink-0 overflow-hidden rounded-control border border-border/60">
                {f.url && <img src={f.url} alt={`Page ${i + 1}`} className="h-full w-full object-cover" />}
                <span className="absolute bottom-0.5 left-0.5 rounded-pill bg-black/55 px-1.5 text-2xs font-semibold text-white">{i + 1}</span>
              </span>
            ))}
            <button type="button" onClick={() => (cam === "live" ? void shoot() : camera.current?.pick())} className={cn("grid h-16 w-12 shrink-0 place-items-center rounded-control border-2 border-dashed border-border text-fg-muted", focusRing)} aria-label="Add page">
              <Plus className="h-5 w-5" />
            </button>
          </div>
          <div className="grid grid-cols-3 items-center px-6 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] pt-1">
            <Button variant="ghost" size="lg" className="justify-self-start rounded-pill" onClick={retake} disabled={!pages.length}>
              <RotateCcw className="h-5 w-5" /> Retake
            </Button>
            <button
              type="button"
              aria-label={cam === "live" ? "Take photo" : "Choose photos"}
              onClick={() => (cam === "live" ? void shoot() : camera.current?.pick())}
              disabled={composer.busy}
              className={cn("grid h-20 w-20 place-items-center justify-self-center rounded-pill border-4 border-primary bg-surface shadow-card transition-transform duration-fast active:scale-95", focusRing)}
            >
              <span className="h-14 w-14 rounded-pill bg-primary" />
            </button>
            <Button variant="primary" size="lg" className="justify-self-end rounded-pill" onClick={() => setStep("review")} disabled={!pages.length}>
              <Check className="h-5 w-5" /> Done{pages.length ? ` (${pages.length})` : ""}
            </Button>
          </div>
        </>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pb-4">
            <PageStrip files={pages} onChange={(files) => composer.change({ ...composer.value, files })} />
            <Button variant="outline-primary" size="lg" className="w-full rounded-pill" onClick={() => setStep("camera")}>
              <Plus className="h-5 w-5" /> Add page
            </Button>
            <div className="space-y-2">
              <label htmlFor="hw-note-m" className="text-base font-medium text-fg">
                Add a note for your teacher (optional)
              </label>
              <Input id="hw-note-m" value={composer.value.note} onChange={(e) => composer.change({ ...composer.value, note: e.target.value })} className="h-12 text-base" maxLength={300} />
            </div>
            {!online && (
              <p className="flex items-start gap-2 rounded-tile bg-info-soft px-4 py-3 text-sm text-fg">
                <WifiOff aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /> Saved as draft — will send automatically when you're online.
              </p>
            )}
          </div>
          <div className="border-t border-border/60 bg-surface px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3">
            <Button variant="primary" size="xl" className="h-14 w-full rounded-pill text-base" disabled={!composer.ready || composer.sending} onClick={submit}>
              {composer.sending ? "Sending…" : online ? `Submit ${pages.length} ${pages.length === 1 ? "page" : "pages"}` : "Save and send later"}
            </Button>
          </div>
        </div>
      )}
      <ImageEditor
        open={queue.length > 0}
        file={queue[0] ?? null}
        preset="document"
        onCancel={() => setQueue((q) => q.slice(1))}
        onDone={(r) => {
          composer.setBusy(true);
          keepEditedPhoto(r.file)
            .then((f) => {
              latest.current = { ...latest.current, files: [...latest.current.files, f] };
              composer.change(latest.current);
            })
            .catch(() => toast.error("This photo couldn't be added."))
            .finally(() => {
              URL.revokeObjectURL(r.url);
              composer.setBusy(false);
              setQueue((q) => q.slice(1));
            });
        }}
      />
    </Screen>
  );
}

/** The full-screen frame: close, title, due subtitle. */
function Screen({ title, subtitle, onClose, children }: { title: string; subtitle: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div role="dialog" aria-modal="true" aria-label={`Submit: ${title}`} className="fixed inset-0 z-50 flex flex-col bg-surface">
      <header className="flex items-center gap-3 px-3 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        <button type="button" onClick={onClose} aria-label="Close" className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-pill text-fg hover:bg-surface-muted", focusRing)}>
          <ArrowLeft className="h-5 w-5 sm:hidden" />
          <X className="hidden h-5 w-5 sm:block" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold text-fg">{title}</h1>
          <p className="truncate text-sm text-fg-muted">{subtitle}</p>
        </div>
      </header>
      {children}
    </div>
  );
}
