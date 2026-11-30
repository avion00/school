import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, ChevronLeft, ChevronRight, Eye, Pause, Play, Send, Users, X } from "lucide-react";
import { toast } from "sonner";

import { NOTICE_CATEGORY, ago, fmtCount, longDate } from "@/components/communication/meta";
import { AppScreen } from "@/components/communication/PhoneScreens";
import { RingChart } from "@/components/charts/RingChart";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { AutoChip } from "@/components/ui/AutoChip";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DateInput } from "@/components/ui/DateInput";
import { Dropdown } from "@/components/ui/Dropdown";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { RichText } from "@/components/ui/RichTextEditor";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { SchoolEmblem } from "@/components/exams/SchoolEmblem";
import { useBranding } from "@/hooks/useBranding";
import { useCommNow, useNotice, useOutboxMessage, useRemindNonReaders, useUpdateNotice } from "@/hooks/communication/useCommunication";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { fadeIn } from "@/lib/motion";
import type { NoticeView } from "@/services/noticeService";
import type { NoticeCategory } from "@/types/communication";

/** What parents see in the app for the selected notice. */
export function NoticePreviewCard({ id }: { id: string | null }) {
  const query = useNotice(id);
  const now = useCommNow();
  return (
    <Card title="Notice Preview" icon={Eye} className="h-full">
      {!id ? (
        <p className="py-10 text-center text-sm text-fg-muted">Select a notice to preview it.</p>
      ) : (
        <AsyncContent query={query} compact skeleton={<Skeleton className="mx-auto h-96 w-60 rounded-[2rem]" />}>
          {(n) => (
            <AppScreen
              chip={NOTICE_CATEGORY[n.category]}
              when={n.status === "scheduled" ? "Scheduled" : ago(n.publishAt, now)}
              title={n.title}
              body={n.body}
              attachment={n.attachments[0] ?? null}
              action={n.requireAck ? "Acknowledge" : n.rsvp ? "RSVP" : "View Details"}
              label={`App preview of ${n.title}`}
            />
          )}
        </AsyncContent>
      )}
    </Card>
  );
}

/** Read status of the selected notice, with an SMS reminder to non-readers. */
export function ReadStatusCard({ id }: { id: string | null }) {
  const query = useNotice(id);
  const message = useOutboxMessage(query.data?.messageId ?? null);
  const remind = useRemindNonReaders();
  return (
    <Card title="Read Status" icon={BarChart3} className="h-full">
      {!id ? (
        <p className="py-10 text-center text-sm text-fg-muted">Select a notice.</p>
      ) : (
        <AsyncContent query={query} compact skeleton={<Skeleton className="mx-auto h-40 w-40 rounded-pill" />}>
          {(n: NoticeView) =>
            n.status === "draft" || n.status === "scheduled" ? (
              <p className="py-8 text-center text-sm text-fg-muted">
                {n.status === "draft" ? "Not sent yet." : `Goes to ${fmtCount(n.recipientCount)} people on ${longDate(n.publishAt)}.`}
              </p>
            ) : (
              <div className="space-y-4">
                <div className="relative mx-auto w-fit">
                  <RingChart value={n.readPct} label={`${n.readPct}% read`} size="xl" thickness={7} showValue />
                  <span className="absolute inset-x-0 bottom-9 text-center text-xs text-fg-muted">Read</span>
                </div>
                <dl className="space-y-1.5 text-sm">
                  <div className="flex items-center justify-between">
                    <dt className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-pill bg-primary" aria-hidden /> Read
                    </dt>
                    <dd className="font-semibold tabular">{fmtCount(n.readCount)}</dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-pill bg-surface-muted ring-1 ring-border" aria-hidden /> Not read
                    </dt>
                    <dd className="font-semibold tabular">{fmtCount(n.notRead)}</dd>
                  </div>
                </dl>
                {n.notRead > 0 && n.status === "published" && (
                  <>
                    <p className="flex items-center gap-2 rounded-tile bg-success-soft/60 px-3 py-2.5 text-sm text-fg">
                      <Users className="h-4 w-4 text-success" aria-hidden />
                      Not read: {fmtCount(n.notRead)} people
                    </p>
                    <Button permission="communication.create"
                      shape="pill"
                      className="w-full"
                      loading={remind.isPending}
                      onClick={() => remind.mutate({ id: n.id }, { onSuccess: (r) => toast.success(`SMS reminder sent to ${fmtCount(r.recipients)} people.`) })}
                    >
                      <Send aria-hidden />
                      Send SMS reminder
                    </Button>
                  </>
                )}
                {message.data?.fallbackAfterHours ? <AutoChip rule={`SMS after ${message.data.fallbackAfterHours} hrs unread`} className="justify-center" /> : null}
              </div>
            )
          }
        </AsyncContent>
      )}
    </Card>
  );
}

/** Correct a published notice (the app shows the new text; SMS already sent can't change). */
export function EditNoticeDialog({ notice, onOpenChange }: { notice: NoticeView | null; onOpenChange: (open: boolean) => void }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState<NoticeCategory>("general");
  const [expires, setExpires] = useState("");
  const save = useUpdateNotice();
  useEffect(() => {
    if (!notice) return;
    setTitle(notice.title);
    setBody(notice.body);
    setCategory(notice.category);
    setExpires(notice.expiresAt?.slice(0, 10) ?? "");
  }, [notice]);
  return (
    <Dialog open={!!notice} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit notice</DialogTitle>
          <DialogDescription>Parents see the corrected text in the app. SMS that already went out can't change.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <FormField label="Title" required>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </FormField>
          <FormField label="Text" required>
            <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={5} />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Category">
              <Dropdown
                label="Category"
                value={category}
                onSelect={(v) => setCategory(v as NoticeCategory)}
                items={(Object.keys(NOTICE_CATEGORY) as NoticeCategory[]).map((c) => ({ value: c, label: NOTICE_CATEGORY[c].label }))}
                trigger={
                  <Button variant="outline" className="w-full justify-between">
                    {NOTICE_CATEGORY[category].label}
                  </Button>
                }
              />
            </FormField>
            <FormField label="Expires on" hint="Leave empty to keep it up">
              <DateInput value={expires} onChange={(e) => setExpires(e.target.value)} />
            </FormField>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button permission="communication.edit"
            shape="pill"
            loading={save.isPending}
            onClick={() =>
              notice &&
              save.mutate(
                { id: notice.id, edit: { title, body, category, expiresAt: expires ? `${expires}T23:59:00` : null } },
                {
                  onSuccess: () => {
                    toast.success("Notice updated.");
                    onOpenChange(false);
                  },
                },
              )
            }
          >
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Display Mode: published notices full screen for the school TV, one at a
 * time (pinned first), rotating every `seconds`. Space pauses, arrows step,
 * Esc closes. Reduced motion: notices swap without sliding.
 */
export function DisplayMode({ notices, seconds, onClose }: { notices: NoticeView[]; seconds: number; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const ref = useRef<HTMLDivElement>(null);
  const list = notices.length ? notices : [];
  const n = list[i % Math.max(1, list.length)];

  useEffect(() => {
    ref.current?.focus();
    void ref.current?.requestFullscreen?.().catch(() => undefined);
    return () => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, []);
  useEffect(() => {
    if (paused || list.length < 2) return;
    const t = window.setTimeout(() => setI((x) => (x + 1) % list.length), seconds * 1000);
    return () => window.clearTimeout(t);
  }, [i, paused, seconds, list.length]);

  const step = (d: number) => setI((x) => (x + d + list.length) % list.length);
  const school = useBranding();

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Notice display mode"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
        if (e.key === "ArrowRight") step(1);
        if (e.key === "ArrowLeft") step(-1);
        if (e.key === " ") {
          e.preventDefault();
          setPaused((p) => !p);
        }
      }}
      className="fixed inset-0 z-[80] flex flex-col bg-shell p-8 outline-none md:p-14"
    >
      <header className="flex items-center gap-3">
        <SchoolEmblem className="h-10 w-10" />
        <span className="text-2xl font-semibold text-fg">{school.name} · Notice Board</span>
        <span className="ml-auto flex items-center gap-2">
          <Button variant="outline" shape="pill" onClick={() => step(-1)} aria-label="Previous notice">
            <ChevronLeft aria-hidden />
          </Button>
          <Button variant="outline" shape="pill" onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play" : "Pause"}>
            {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
          </Button>
          <Button variant="outline" shape="pill" onClick={() => step(1)} aria-label="Next notice">
            <ChevronRight aria-hidden />
          </Button>
          <Button variant="outline" shape="pill" onClick={onClose}>
            <X aria-hidden />
            Close
          </Button>
        </span>
      </header>
      <div className="relative flex flex-1 items-center">
        <AnimatePresence mode="wait">
          {n && (
            <motion.article
              key={n.id}
              variants={reduced ? fadeIn : undefined}
              initial={reduced ? "hidden" : { opacity: 0, x: 40 }}
              animate={reduced ? "show" : { opacity: 1, x: 0, transition: { duration: 0.3 } }}
              exit={reduced ? "hidden" : { opacity: 0, x: -40, transition: { duration: 0.2 } }}
              aria-live="polite"
              className="mx-auto w-full max-w-5xl space-y-6"
            >
              <div className="flex flex-wrap items-center gap-3">
                <StatusChip tone={NOTICE_CATEGORY[n.category].tone} size="md">
                  {NOTICE_CATEGORY[n.category].label}
                </StatusChip>
                {n.pinned && (
                  <StatusChip tone="brand" size="md">
                    Pinned
                  </StatusChip>
                )}
                <span className="text-lg text-fg-muted">{longDate(n.publishAt)}</span>
              </div>
              <h2 className="text-display font-semibold leading-tight text-fg">{n.title}</h2>
              <RichText text={n.body} className="text-2xl leading-relaxed text-fg/90" />
              <p className="text-lg text-fg-muted">{n.audience.label}</p>
            </motion.article>
          )}
        </AnimatePresence>
      </div>
      <footer className="space-y-2">
        <div className="flex justify-center gap-2" aria-hidden>
          {list.map((x, j) => (
            <span key={x.id} className={j === i % list.length ? "h-2 w-8 rounded-pill bg-primary" : "h-2 w-2 rounded-pill bg-fg/20"} />
          ))}
        </div>
        <p className="text-center text-sm text-fg-muted">
          {i % Math.max(1, list.length) + 1} of {list.length} · {paused ? "Paused" : `next in ${seconds} s`} · Space pauses, arrows step, Esc closes
        </p>
      </footer>
    </div>
  );
}
