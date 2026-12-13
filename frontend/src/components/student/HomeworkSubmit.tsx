/**
 * Handing in homework: the composer for each kind (photos via PhotoPicker, a
 * file, a written answer, or just "done") and the success moment. Drafts are
 * kept on the device as the student works (useHomeworkComposer).
 */
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

import { SuccessCheck } from "@/components/motion";
import { PhotoPicker } from "@/components/student/homework/PhotoPages";
import { FileDropzone, FileRow } from "@/components/ui/FileDropzone";
import { Textarea } from "@/components/ui/textarea";
import { useUploadLimits } from "@/hooks/useUploadLimits";
import { useFormat } from "@/hooks/useFormat";
import { uploadMaxBytes } from "@/lib/settings/platform/ops";
import { keepFile } from "@/lib/student/uploads";
import { cn } from "@/lib/utils";
import type { HomeworkFile, MyHomework } from "@/types/homework";

/* ── File ─────────────────────────────────────────────────────────────── */

const FILE_TYPES = ".pdf,.doc,.docx,.xlsx,.xls,.ppt,.pptx,.jpg,.jpeg,.png";

function FileComposer({ files, onChange, setBusy, onError }: { files: HomeworkFile[]; onChange: (f: HomeworkFile[]) => void; setBusy: (b: boolean) => void; onError: (m: string) => void }) {
  const limits = useUploadLimits();
  const max = uploadMaxBytes("document", 10 * 1024 * 1024, limits);
  const add = async (list: File[]) => {
    setBusy(true);
    try {
      const done = await Promise.all(list.map((f) => keepFile(f, max)));
      onChange([...files, ...done]);
    } catch (e) {
      onError(e instanceof Error ? e.message : "This file couldn't be added.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2">
      <FileDropzone accept={FILE_TYPES} maxBytes={max} multiple onFiles={(f) => void add(f)} onError={onError} hint="PDF, Word, Excel, PowerPoint or a photo" />
      {files.map((f) => (
        <FileRow key={f.id} name={f.name} size={f.size} status="Ready to send" onRemove={() => onChange(files.filter((x) => x.id !== f.id))} />
      ))}
    </div>
  );
}

/* ── Composer ─────────────────────────────────────────────────────────── */

export interface ComposerValue {
  text: string;
  files: HomeworkFile[];
  /** The optional note for the teacher. */
  note: string;
}

/** The answer area for one homework; `onChange` fires as the student works (the page keeps the draft). */
export function HomeworkComposer({ item, value, onChange, savedAt, onError, busy, setBusy, onTakePhoto }: { item: MyHomework; value: ComposerValue; onChange: (v: ComposerValue) => void; savedAt: number | null; onError: (m: string) => void; busy: boolean; setBusy: (b: boolean) => void; onTakePhoto?: () => void }) {
  const format = useFormat();
  const type = item.homework.submissionType;
  if (type === "none") return <p className="text-sm text-fg-muted">Nothing to upload. When you have finished, tap “Mark as done”.</p>;
  if (type === "photo") return <PhotoPicker files={value.files} onChange={(files) => onChange({ ...value, files })} busy={busy} setBusy={setBusy} onError={onError} onTakePhoto={onTakePhoto} />;
  if (type === "file") return <FileComposer files={value.files} onChange={(files) => onChange({ ...value, files })} setBusy={setBusy} onError={onError} />;
  const words = value.text.trim() ? value.text.trim().split(/\s+/).length : 0;
  return (
    <div className="space-y-1.5">
      <label htmlFor="hw-answer" className="text-sm font-semibold text-fg">
        Your answer
      </label>
      <Textarea id="hw-answer" value={value.text} onChange={(e) => onChange({ ...value, text: e.target.value })} rows={9} className="min-h-[12rem] text-base leading-relaxed" placeholder="Write your answer here…" />
      <p className="flex justify-between text-xs text-fg-muted" aria-live="polite">
        <span>
          {words} {words === 1 ? "word" : "words"}
        </span>
        {savedAt && <span>Draft saved {format.time(new Date(savedAt).toISOString())}</span>}
      </p>
    </div>
  );
}

/** "Submitted on time ✓": the check draws, a few dots burst (not with reduced motion). */
export function SubmitSuccess({ late, queued }: { late: boolean; queued: boolean }) {
  const reduce = useReducedMotion();
  const dots = Array.from({ length: 10 }, (_, i) => i);
  const [show, setShow] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setShow(false), 1400);
    return () => clearTimeout(id);
  }, []);
  return (
    <motion.div role="status" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.25 }} className="relative flex flex-col items-center gap-1 overflow-hidden rounded-card bg-success-soft/60 px-4 py-6 text-center">
      {!reduce && show && !queued && (
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-12">
          {dots.map((i) => {
            const angle = (i / dots.length) * Math.PI * 2;
            return (
              <motion.span
                key={i}
                className={cn("absolute h-2 w-2 rounded-pill", i % 3 === 0 ? "bg-primary" : i % 3 === 1 ? "bg-success" : "bg-warning")}
                initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                animate={{ x: Math.cos(angle) * 70, y: Math.sin(angle) * 50, opacity: 0, scale: 0.6 }}
                transition={{ duration: 0.9, ease: "easeOut" }}
              />
            );
          })}
        </div>
      )}
      <SuccessCheck size={52} />
      <p className="text-base font-semibold text-fg">{queued ? "Saved. It will send when you're online." : late ? "Submitted late ✓" : "Submitted on time ✓"}</p>
      {!queued && <p className="text-sm text-fg-muted">Your teacher will check it soon.</p>}
    </motion.div>
  );
}
