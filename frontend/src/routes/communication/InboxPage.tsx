import { useEffect, useRef, useState } from "react";
import { Inbox, MessagesSquare, Plus, Settings2 } from "lucide-react";
import { toast } from "sonner";

import { CommPage } from "@/components/communication/CommPage";
import { ChatPanel, ContextPanel, ConversationList } from "@/components/communication/inbox/InboxParts";
import { TAG } from "@/components/communication/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import { SearchField } from "@/components/ui/FilterBar";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { ListSkeleton } from "@/components/ui/ListItem";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { useCommNow, useConversations, useInboxCounts, useNewConversation, useStudentSearch } from "@/hooks/communication/useCommunication";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useFillHeight } from "@/hooks/useFillHeight";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useUrlState } from "@/hooks/useUrlState";
import { cn } from "@/lib/utils";
import type { InboxTab } from "@/services/inboxService";
import type { ConversationTag } from "@/types/communication";

const DETAILS_KEY = "inbox-details";

/** Whether the student column shows on wide screens (remembered). */
function useDetailsColumn() {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(DETAILS_KEY) !== "0";
    } catch {
      return true;
    }
  });
  const toggle = () =>
    setOpen((o) => {
      try {
        localStorage.setItem(DETAILS_KEY, o ? "0" : "1");
      } catch {
        /* preference just isn't remembered */
      }
      return !o;
    });
  return [open, toggle] as const;
}

/** Communication › Inbox: two-way conversations with parents. Phones: list → chat. */
export function InboxPage() {
  const now = useCommNow(30_000);
  const phone = useMediaQuery("(max-width: 1023px)");
  const [url, setUrl] = useUrlState({ tab: "all", q: "", c: "" });
  const tab = url.tab as InboxTab;
  const query = useConversations(tab, url.q);
  const counts = useInboxCounts();
  const [creating, setCreating] = useState(false);
  const [rules, setRules] = useState(false);
  // The chat opened by default stays open: a new message re-sorting the list doesn't swap it.
  const firstId = query.data?.[0]?.id ?? null;
  const [opened, setOpened] = useState<string | null>(null);
  useEffect(() => {
    if (!opened && firstId) setOpened(firstId);
  }, [opened, firstId]);
  const selected = url.c || (phone ? null : opened ?? firstId);

  // Student details: a column on wide screens, a drawer otherwise.
  const wide = useMediaQuery("(min-width: 1536px)");
  const [column, toggleColumn] = useDetailsColumn();
  const [sheet, setSheet] = useState(false);
  const details = wide ? { open: column, toggle: toggleColumn } : { open: sheet, toggle: () => setSheet((o) => !o) };
  const showColumn = wide && column && !!selected;
  const fill = useFillHeight();

  // Conversations whose last message is new since the last refresh get a soft highlight.
  const seen = useRef(new Map<string, string>());
  const [fresh, setFresh] = useState(new Set<string>());
  useEffect(() => {
    if (!query.data) return;
    const next = new Set<string>();
    for (const c of query.data) {
      const prev = seen.current.get(c.id);
      if (prev && prev !== c.lastMessageAt && c.unread) next.add(c.id);
      seen.current.set(c.id, c.lastMessageAt);
    }
    if (next.size) {
      setFresh(next);
      const first = query.data.find((c) => next.has(c.id));
      if (first) toast.message(`New message from ${first.parentName}`, { description: first.lastMessage });
    }
  }, [query.data]);

  const list = (
    <Card className="flex h-full min-h-0 flex-col p-card">
      <div className="mb-3 flex items-center gap-2">
        <MessagesSquare className="h-5 w-5 text-fg" aria-hidden />
        <h2 className="text-lg font-semibold text-fg">Conversations</h2>
      </div>
      <SegmentedControl
        ariaLabel="Filter conversations"
        size="xs"
        variant="pills"
        stretch
        className="gap-1 [&>button]:flex-auto [&>button]:px-1.5"
        value={tab}
        onChange={(v) => setUrl({ tab: v })}
        options={[
          { value: "all", label: "All" },
          { value: "unread", label: "Unread", count: counts.data?.unread ?? null },
          { value: "urgent", label: "Urgent", count: counts.data?.urgent ?? null, tone: "danger" },
          { value: "assigned", label: "Mine", srLabel: "Assigned to me" },
        ]}
      />
      <SearchField value={url.q} onChange={(q) => setUrl({ q })} label="Search conversations" placeholder="Search conversations…" className="mt-3" />
      <div className="-mx-1 mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1">
        <AsyncContent query={query} compact skeleton={<ListSkeleton rows={6} />} empty={{ title: tab === "assigned" ? "Nothing assigned to you" : "No conversations", icon: Inbox }}>
          {(rows) => <ConversationList list={rows} selected={selected} now={now} fresh={fresh} onOpen={(id) => setUrl({ c: id })} />}
        </AsyncContent>
      </div>
    </Card>
  );

  const drawer = selected && (
    <Drawer open={!wide && sheet} onOpenChange={setSheet} title="Student details" side={phone ? "bottom" : "right"} widthClassName="max-w-sm">
      <div className="density-compact p-4">
        <ContextPanel id={selected} now={now} />
      </div>
    </Drawer>
  );

  // On a phone an open chat takes the whole screen; Back returns to the list.
  if (phone && selected) {
    return (
      <div className="density-compact">
        <h1 className="sr-only">Inbox</h1>
        <div ref={fill.ref} style={{ height: fill.height }} className="-mb-6">
          <ChatPanel id={selected} now={now} details={details} onBack={() => setUrl({ c: "" })} />
        </div>
        {drawer}
      </div>
    );
  }

  return (
    <CommPage
      crumbs={[{ label: "Inbox" }]}
      title="Inbox"
      description="Two-way conversations with parents and teachers."
      actions={
        <>
          <Button permission="communication.edit" variant="outline-primary" shape="pill" size="lg" onClick={() => setRules(true)}>
            <Settings2 aria-hidden />
            Assign Rules
          </Button>
          <Button permission="communication.create" shape="pill" size="lg" onClick={() => setCreating(true)}>
            <Plus aria-hidden />
            New Conversation
          </Button>
        </>
      }
    >
      {phone ? (
        list
      ) : (
        <div
          ref={fill.ref}
          style={{ height: fill.height }}
          // Reaches the bottom of the screen; each pane scrolls by itself.
          className={cn("!-mb-6 grid grid-rows-[minmax(0,1fr)] gap-grid lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[18.5rem_minmax(0,1fr)]", showColumn && "2xl:grid-cols-[18.5rem_minmax(0,1fr)_17.5rem]")}
        >
          {list}
          {selected ? <ChatPanel id={selected} now={now} details={details} /> : <Card className="grid place-items-center p-card text-sm text-fg-muted">Pick a conversation.</Card>}
          {showColumn && (
            <aside aria-label="Student details" className="min-h-0 overflow-y-auto overscroll-contain animate-in fade-in-0 duration-200">
              <ContextPanel id={selected} now={now} />
            </aside>
          )}
        </div>
      )}
      {!phone && drawer}
      <NewConversationDialog open={creating} onOpenChange={setCreating} onCreated={(id) => setUrl({ c: id, tab: "all" })} />
      <AssignRulesDialog open={rules} onOpenChange={setRules} />
    </CommPage>
  );
}

function NewConversationDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (id: string) => void }) {
  const [q, setQ] = useState("");
  const debounced = useDebouncedValue(q, 250);
  const results = useStudentSearch(debounced);
  const [student, setStudent] = useState<{ id: string; name: string; classLabel: string; parent: string } | null>(null);
  const [text, setText] = useState("");
  const [tag, setTag] = useState<ConversationTag>("general");
  const create = useNewConversation();
  useEffect(() => {
    if (!open) {
      setQ("");
      setStudent(null);
      setText("");
    }
  }, [open]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>New conversation</DialogTitle>
          <DialogDescription>Message a student's parent in the app. Replies arrive here.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {student ? (
            <div className="flex items-center gap-3 rounded-tile bg-surface-muted p-3">
              <PersonAvatar name={student.parent} size="md" />
              <span className="flex-1 text-sm">
                <span className="block font-medium text-fg">{student.parent}</span>
                <span className="block text-fg-muted">
                  Parent of {student.name} · {student.classLabel}
                </span>
              </span>
              <Button variant="ghost" size="sm" onClick={() => setStudent(null)}>
                Change
              </Button>
            </div>
          ) : (
            <FormField label="Student or parent">
              <div>
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a name or class, e.g. 8A" autoFocus />
                {!!results.data?.length && (
                  <ul className="mt-2 max-h-56 divide-y divide-border overflow-y-auto rounded-tile border border-border" role="listbox" aria-label="Matching students">
                    {results.data.map((r) => (
                      <li key={r.id}>
                        <button type="button" role="option" aria-selected={false} onClick={() => setStudent(r)} className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60">
                          <span className="flex-1">
                            {r.name} <span className="text-fg-muted">· {r.classLabel}</span>
                          </span>
                          <span className="text-xs text-fg-muted">{r.parent}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </FormField>
          )}
          <FormField label="Topic">
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(TAG) as ConversationTag[]).map((t) => (
                <button key={t} type="button" aria-pressed={tag === t} onClick={() => setTag(t)} className="rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                  <StatusChip tone={TAG[t].tone} appearance={tag === t ? "solid" : "soft"} size="md">
                    {TAG[t].label}
                  </StatusChip>
                </button>
              ))}
            </div>
          </FormField>
          <FormField label="Message" required>
            <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} />
          </FormField>
        </div>
        <DialogFooter>
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            shape="pill"
            disabled={!student || !text.trim()}
            loading={create.isPending}
            onClick={() =>
              student &&
              create.mutate(
                { studentId: student.id, text, tags: [tag] },
                {
                  onSuccess: (id) => {
                    toast.success(`Message sent to ${student.parent}.`);
                    onOpenChange(false);
                    onCreated(id);
                  },
                },
              )
            }
          >
            Send
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const RULES = [
  { id: "fees", title: "Fee questions go to Accounts", description: "Tagged Fees → the accounts desk" },
  { id: "attendance", title: "Absence and leave go to the class teacher", description: "Tagged Attendance → the student's class teacher" },
  { id: "urgent", title: "Urgent or upset messages go to the principal", description: "✨ Urgent tone flag → you, within 1 hour" },
  { id: "transport", title: "Bus questions go to the transport desk", description: "Tagged Transport → transport coordinator" },
];

function AssignRulesDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [on, setOn] = useState<Record<string, boolean>>({ fees: true, attendance: true, urgent: true, transport: false });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Assign rules</DialogTitle>
          <DialogDescription>New conversations are assigned by their tag. You can always reassign one by hand.</DialogDescription>
        </DialogHeader>
        <div className="divide-y divide-border">
          {RULES.map((r) => (
            <RuleToggleRow key={r.id} title={r.title} description={r.description} checked={on[r.id]} onCheckedChange={(v) => setOn((x) => ({ ...x, [r.id]: v }))} />
          ))}
        </div>
        <DialogFooter>
          <Button
            shape="pill"
            onClick={() => {
              toast.success("Assign rules saved.");
              onOpenChange(false);
            }}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

