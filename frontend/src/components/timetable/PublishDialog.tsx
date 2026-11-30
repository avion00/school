import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { panelSwap, pulseOnce } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { TimetableRules, TimetableVersion } from "@/types/timetable";

type Channel = "app" | "sms" | "email";

export interface PublishRequest {
  /** Empty = every class with changes. */
  sectionIds: string[];
  notify: { teachers: boolean; students: boolean; parents: boolean; channels: Channel[] };
  note?: string;
}

const CHANNEL_LABEL: Record<Channel, string> = { app: "App", sms: "SMS", email: "Email" };

/**
 * Publish the draft: which classes, who hears about it and how, an optional
 * note, then a short progress state and a ✓ with the new version number.
 */
export function PublishDialog({
  open,
  onOpenChange,
  section,
  changes,
  classesWithChanges,
  defaults,
  onPublish,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The class being edited ("Class 8A"), for "this class only". */
  section: { id: string; label: string } | null;
  /** Unpublished changes in that class / in the whole draft. */
  changes: { thisClass: number; all: number };
  classesWithChanges: number;
  defaults: TimetableRules["publishing"];
  onPublish: (req: PublishRequest) => Promise<TimetableVersion | null>;
}) {
  const [scope, setScope] = useState<"class" | "all">("class");
  const [notify, setNotify] = useState({ teachers: defaults.notifyTeachers, students: defaults.notifyStudents, parents: defaults.notifyParents });
  const [channels, setChannels] = useState<Channel[]>(defaults.channels);
  const [note, setNote] = useState("");
  const [state, setState] = useState<"form" | "publishing" | "done">("form");
  const [version, setVersion] = useState<TimetableVersion | null>(null);

  useEffect(() => {
    if (!open) return;
    setState("form");
    setVersion(null);
    setScope(section && changes.thisClass > 0 && classesWithChanges > 1 ? "class" : "all");
  }, [open, section, changes.thisClass, classesWithChanges]);

  const count = scope === "class" ? changes.thisClass : changes.all;
  const toggleChannel = (c: Channel) => setChannels((cur) => (cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]));

  const submit = async () => {
    setState("publishing");
    try {
      const v = await onPublish({ sectionIds: scope === "class" && section ? [section.id] : [], notify: { ...notify, channels }, note: note.trim() || undefined });
      setVersion(v);
      setState("done");
    } catch {
      setState("form");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => state !== "publishing" && onOpenChange(o)}>
      <DialogContent className="max-w-md bg-surface">
        <AnimatePresence mode="wait" initial={false}>
          {state === "done" ? (
            <motion.div key="done" variants={panelSwap} initial="hidden" animate="show" exit="exit" className="flex flex-col items-center gap-3 py-6 text-center" aria-live="polite">
              <motion.span variants={pulseOnce} initial="idle" animate="pulse">
                <CheckCircle2 className="h-12 w-12 text-success" aria-hidden />
              </motion.span>
              <DialogTitle>Timetable v{version?.number} published</DialogTitle>
              <DialogDescription>
                {count} {count === 1 ? "change is" : "changes are"} live
                {notify.teachers || notify.students || notify.parents ? ` · notified by ${channels.map((c) => CHANNEL_LABEL[c]).join(", ") || "app"}` : ""}.
              </DialogDescription>
              <Button onClick={() => onOpenChange(false)} className="mt-2">Done</Button>
            </motion.div>
          ) : (
            <motion.div key="form" variants={panelSwap} initial="hidden" animate="show" exit="exit" className="grid gap-5">
              <DialogHeader>
                <DialogTitle>Publish changes</DialogTitle>
                <DialogDescription>Everyone sees the new timetable as soon as it is published.</DialogDescription>
              </DialogHeader>

              {section && classesWithChanges > 1 && changes.thisClass > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-fg-muted">Publish</p>
                  <SegmentedControl
                    ariaLabel="What to publish"
                    value={scope}
                    onChange={setScope}
                    options={[
                      { value: "class", label: `${section.label} only` },
                      { value: "all", label: `All ${classesWithChanges} classes` },
                    ]}
                  />
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-medium text-fg-muted">Notify</p>
                {(["teachers", "students", "parents"] as const).map((k) => (
                  <label key={k} className="flex items-center justify-between gap-3 text-sm text-fg">
                    <span className="capitalize">{k}</span>
                    <Switch checked={notify[k]} onCheckedChange={(v) => setNotify((n) => ({ ...n, [k]: v }))} aria-label={`Notify ${k}`} />
                  </label>
                ))}
                <div className="flex flex-wrap gap-1.5 pt-1" role="group" aria-label="Channels">
                  {(Object.keys(CHANNEL_LABEL) as Channel[]).map((c) => (
                    <Button key={c} size="xs" variant={channels.includes(c) ? "soft" : "outline"} aria-pressed={channels.includes(c)} onClick={() => toggleChannel(c)}>
                      {CHANNEL_LABEL[c]}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="publish-note" className="text-xs font-medium text-fg-muted">Note (optional)</label>
                <Textarea id="publish-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Science moved to the lab on Tuesdays" />
              </div>

              <p className="rounded-control bg-surface-muted px-3 py-2 text-sm text-fg">
                <span className="font-semibold">{count}</span> {count === 1 ? "change" : "changes"}
                {scope === "all" ? ` in ${classesWithChanges} ${classesWithChanges === 1 ? "class" : "classes"}` : section ? ` in ${section.label}` : ""}
              </p>

              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => onOpenChange(false)} disabled={state === "publishing"}>Cancel</Button>
                <Button onClick={() => void submit()} disabled={state === "publishing" || count === 0} className={cn("gap-2")}>
                  {state === "publishing" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
                  {state === "publishing" ? "Publishing…" : "Publish"}
                </Button>
              </DialogFooter>
            </motion.div>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}
