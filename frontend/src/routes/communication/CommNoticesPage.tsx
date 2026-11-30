import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CalendarDays, ChevronDown, LayoutGrid, Megaphone, Monitor, Plus, Users } from "lucide-react";
import { toast } from "sonner";

import { CommPage } from "@/components/communication/CommPage";
import { NOTICE_CATEGORY, NOTICE_STATUS, commPaths, longDate } from "@/components/communication/meta";
import { NoticeCard } from "@/components/communication/notices/NoticeCard";
import { DisplayMode, EditNoticeDialog, NoticePreviewCard, ReadStatusCard } from "@/components/communication/notices/NoticePanels";
import { PrintSheet } from "@/components/print/PrintSheet";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dropdown } from "@/components/ui/Dropdown";
import { SearchField } from "@/components/ui/FilterBar";
import { ListSkeleton } from "@/components/ui/ListItem";
import { RichText } from "@/components/ui/RichTextEditor";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { useBranding } from "@/hooks/useBranding";
import {
  useArchiveNotice,
  useCancelMessage,
  useCommNow,
  useDeleteNotice,
  useDisplayNotices,
  useDuplicateNotice,
  useNoticeCounts,
  useNotices,
  usePinNotice,
  usePublishNotice,
  useRestoreNotice,
} from "@/hooks/communication/useCommunication";
import { usePrint } from "@/hooks/usePrint";
import { useUrlState } from "@/hooks/useUrlState";
import { addDays } from "@/lib/communication/time";
import type { NoticeView } from "@/services/noticeService";
import type { AudienceRole, NoticeCategory, NoticeStatus } from "@/types/communication";
import { RecordHistory } from "@/components/audit/RecordHistory";

const TABS: NoticeStatus[] = ["published", "scheduled", "draft", "expired", "archived"];
const QUICK_CATS: NoticeCategory[] = ["academic", "event", "holiday", "fees", "general", "urgent"];
const AUDIENCES: { value: AudienceRole | "all"; label: string }[] = [
  { value: "all", label: "Everyone" },
  { value: "parents", label: "Parents" },
  { value: "students", label: "Students" },
  { value: "teachers", label: "Teachers" },
];
const DATES = [
  { value: "all", label: "Any time" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 3 months" },
];

/** Communication › Notices: every announcement, its preview and who has read it. */
export function CommNoticesPage() {
  const school = useBranding();
  const navigate = useNavigate();
  const now = useCommNow();
  const [url, setUrl] = useUrlState({ tab: "published", category: "all", audience: "all", q: "", date: "all", n: "" });
  const tab = (TABS.includes(url.tab as NoticeStatus) ? url.tab : "published") as NoticeStatus;
  const today = now.slice(0, 10);
  const query = useNotices({
    tab,
    category: url.category as NoticeCategory | "all",
    audience: url.audience as AudienceRole | "all",
    search: url.q,
    from: url.date === "all" ? undefined : addDays(today, -Number(url.date)),
  });
  const counts = useNoticeCounts();
  const list = useMemo(() => query.data ?? [], [query.data]);
  const selected = url.n || list[0]?.id || null;

  const [editing, setEditing] = useState<NoticeView | null>(null);
  const [display, setDisplay] = useState<number | null>(null);
  const [printing, setPrinting] = useState<NoticeView | null>(null);
  const { printing: isPrinting, print } = usePrint();
  const displayList = useDisplayNotices();

  const pin = usePinNotice();
  const archive = useArchiveNotice();
  const restore = useRestoreNotice();
  const remove = useDeleteNotice();
  const duplicate = useDuplicateNotice();
  const publish = usePublishNotice();
  const cancel = useCancelMessage();

  useEffect(() => {
    if (!isPrinting) setPrinting(null);
  }, [isPrinting]);

  const actionsFor = (n: NoticeView) => ({
    onView: () => setUrl({ n: n.id }),
    onEdit: () => (n.status === "draft" ? navigate(commPaths.compose({ type: "notice", draft: n.id })) : setEditing(n)),
    onPin: (on: boolean) => pin.mutate({ id: n.id, pinned: on }, { onSuccess: () => toast.success(on ? "Pinned to the top." : "Unpinned.") }),
    onArchive: () => archive.mutate(n.id, { onSuccess: () => toast.success("Notice archived.", { action: { label: "Undo", onClick: () => restore.mutate(n.id) } }) }),
    onRestore: () => restore.mutate(n.id, { onSuccess: () => toast.success("Notice restored.") }),
    onDuplicate: () => duplicate.mutate(n.id, { onSuccess: (id) => navigate(commPaths.compose({ type: "notice", draft: id })) }),
    onDelete: () => remove.mutate(n.id, { onSuccess: () => toast.success("Draft deleted.") }),
    onPublish: () => publish.mutate(n.id, { onSuccess: () => toast.success(n.status === "scheduled" ? "Sending now instead of later." : "Published and sending.") }),
    onCancel: () => n.messageId && cancel.mutate(n.messageId, { onSuccess: () => toast.success("Schedule cancelled — it's back in Drafts.") }),
    onPrint: () => {
      setPrinting(n);
      print();
    },
  });

  return (
    <CommPage
      crumbs={[{ label: "Notices" }]}
      title="Notice Board"
      description="All announcements — published, scheduled and archived."
      actions={
        <>
          <Dropdown
            label="Display mode"
            onSelect={(v) => setDisplay(Number(v))}
            items={[
              { value: "10", label: "School TV · every 10 s" },
              { value: "20", label: "School TV · every 20 s" },
              { value: "40", label: "School TV · every 40 s" },
            ]}
            trigger={
              <Button variant="outline-primary" shape="pill" size="lg">
                <Monitor aria-hidden />
                Display Mode
                <ChevronDown aria-hidden />
              </Button>
            }
          />
          <Button asChild shape="pill" size="lg">
            <Link to={commPaths.compose({ type: "notice" })}>
              <Plus aria-hidden />
              New Notice
            </Link>
          </Button>
        </>
      }
    >
      <div className="space-y-grid">
        <SegmentedControl
          ariaLabel="Notice status"
          variant="surface"
          size="lg"
          value={tab}
          onChange={(v) => setUrl({ tab: v, n: "" })}
          options={TABS.map((t) => ({ value: t, label: NOTICE_STATUS[t], count: t === "expired" || t === "archived" ? null : (counts.data?.[t] ?? null) }))}
        />

        <Card className="flex flex-wrap items-center gap-2 p-3">
          <Dropdown
            label="Audience"
            value={url.audience}
            onSelect={(v) => setUrl({ audience: v })}
            items={AUDIENCES}
            trigger={
              <Button variant="outline" shape="pill" size="sm">
                <Users aria-hidden />
                {url.audience === "all" ? "Audience" : AUDIENCES.find((a) => a.value === url.audience)?.label}
                <ChevronDown aria-hidden />
              </Button>
            }
          />
          <Dropdown
            label="Category"
            value={url.category}
            onSelect={(v) => setUrl({ category: v })}
            items={[{ value: "all", label: "All categories" }, ...(Object.keys(NOTICE_CATEGORY) as NoticeCategory[]).map((c) => ({ value: c, label: NOTICE_CATEGORY[c].label }))]}
            trigger={
              <Button variant="outline" shape="pill" size="sm">
                <LayoutGrid aria-hidden />
                {url.category === "all" ? "Category" : NOTICE_CATEGORY[url.category as NoticeCategory]?.label}
                <ChevronDown aria-hidden />
              </Button>
            }
          />
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick category filters">
            {QUICK_CATS.map((c) => {
              const on = url.category === c;
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setUrl({ category: on ? "all" : c })}
                  className="rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  <StatusChip tone={NOTICE_CATEGORY[c].tone} appearance={on ? "solid" : "soft"} size="md" className="cursor-pointer">
                    {NOTICE_CATEGORY[c].label}
                  </StatusChip>
                </button>
              );
            })}
          </div>
          <Dropdown
            label="Date"
            value={url.date}
            onSelect={(v) => setUrl({ date: v })}
            items={DATES}
            trigger={
              <Button variant="outline" shape="pill" size="sm">
                <CalendarDays aria-hidden />
                {DATES.find((d) => d.value === url.date)?.label ?? "Date"}
                <ChevronDown aria-hidden />
              </Button>
            }
          />
          <SearchField value={url.q} onChange={(q) => setUrl({ q })} label="Search notices" className="ml-auto w-full sm:w-64" />
        </Card>

        <div className="grid gap-grid lg:grid-cols-2 xl:grid-cols-[minmax(0,11fr)_minmax(0,5fr)_minmax(0,5fr)]">
          <section aria-label={`${NOTICE_STATUS[tab]} notices`} className="lg:col-span-2 xl:col-span-1">
            <AsyncContent query={query} skeleton={<Card className="p-card"><ListSkeleton rows={4} /></Card>} empty={{ title: `No ${NOTICE_STATUS[tab].toLowerCase()} notices`, icon: Megaphone }} frame={(x) => <Card className="p-card">{x}</Card>}>
              {(rows) => (
                <div className="space-y-3">
                  {rows.map((n) => (
                    <NoticeCard key={n.id} notice={n} selected={n.id === selected} now={now} actions={actionsFor(n)} />
                  ))}
                </div>
              )}
            </AsyncContent>
          </section>
          <NoticePreviewCard id={selected} />
          <ReadStatusCard id={selected} />
          {selected && <RecordHistory module="communication" ids={[selected]} />}
        </div>
      </div>

      <EditNoticeDialog notice={editing} onOpenChange={(o) => !o && setEditing(null)} />
      {display !== null && displayList.data && <DisplayMode notices={displayList.data} seconds={display} onClose={() => setDisplay(null)} />}
      {isPrinting && printing && (
        <PrintSheet title={printing.title}>
          <article className="notice-print space-y-4 p-8 text-fg">
            <header className="border-b border-border pb-3 text-center">
              <p className="text-xl font-semibold">{school.name}</p>
              <p className="text-sm text-fg-muted">
                {school.location} · {school.website}
              </p>
            </header>
            <p className="text-sm">Date: {longDate(printing.publishAt)}</p>
            <h1 className="text-center text-2xl font-semibold underline">NOTICE</h1>
            <h2 className="text-lg font-semibold">{printing.title}</h2>
            <RichText text={printing.body} className="text-base leading-relaxed" />
            <p className="text-sm text-fg-muted">For: {printing.audience.label}</p>
            <footer className="pt-16 text-right">
              <p className="inline-block border-t border-fg pt-1 text-sm">{printing.author}</p>
            </footer>
          </article>
        </PrintSheet>
      )}
    </CommPage>
  );
}
