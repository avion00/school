import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { ActionDialog } from "@/components/academics/shared";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/DateInput";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { InfoPopover } from "@/components/ui/InfoPopover";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Textarea } from "@/components/ui/textarea";
import { useAidRules, useParentSearch, useToolWrite } from "@/hooks/parents/useParentTools";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useFormat } from "@/hooks/useFormat";
import { AID_CRITERIA } from "@/lib/parents/aid";
import { cn } from "@/lib/utils";
import { parentToolsService, type PersonLite } from "@/services/parentToolsService";
import type { AidRules, AidType, IncomeBand } from "@/types/parents";

import { AID_TYPE, INCOME_BAND, ROLE_NAME } from "./aidMeta";

/** Score out of 100, with what it is made of. */
export function ScorePill({ score, parts }: { score: number; parts?: { label: string; score: number; weight: number; points: number }[] }) {
  const tone = score >= 70 ? "bg-success-soft text-success" : score >= 45 ? "bg-warning-soft text-warning" : "bg-surface-muted text-fg-muted";
  return (
    <span className="inline-flex items-center gap-1">
      <span className={cn("inline-flex h-6 min-w-9 items-center justify-center rounded-pill px-2 text-xs font-semibold tabular", tone)}>{score}</span>
      <InfoPopover label="How the score works">
        <p className="mb-2">A guide for reviewers, out of 100. Each part is scored 0–10 and weighted by the Aid Rules. Reviewers can change a part&apos;s score on the application.</p>
        {parts ? (
          <ul className="space-y-0.5">
            {parts.map((p) => (
              <li key={p.label} className="flex justify-between gap-4">
                <span>{p.label} ({p.weight}%)</span>
                <span className="tabular">{p.points}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p>{AID_CRITERIA.map((c) => c.label).join(" · ")}</p>
        )}
      </InfoPopover>
    </span>
  );
}

/* ── New application ──────────────────────────────────────────────────── */

const TYPES = (Object.keys(AID_TYPE) as AidType[]).map((value) => ({ value, label: AID_TYPE[value] }));
const BANDS = (Object.keys(INCOME_BAND) as IncomeBand[]).map((value) => ({ value, label: INCOME_BAND[value] }));

export function NewAidDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const term = useDebouncedValue(q, 200);
  const search = useParentSearch(term);
  const [parent, setParent] = useState<PersonLite | null>(null);
  const [familyId, setFamilyId] = useState("");
  const [type, setType] = useState<AidType>("need-based");
  const [askAs, setAskAs] = useState<"percent" | "amount">("percent");
  const [ask, setAsk] = useState("");
  const [reason, setReason] = useState("");
  const [members, setMembers] = useState("4");
  const [earners, setEarners] = useState("1");
  const [band, setBand] = useState<IncomeBand>("25k-50k");
  const [special, setSpecial] = useState(false);
  const create = useToolWrite(parentToolsService.createAid);
  useEffect(() => {
    if (open) {
      setQ("");
      setParent(null);
      setFamilyId("");
      setAsk("");
      setReason("");
      setSpecial(false);
    }
  }, [open]);
  const pick = async (p: PersonLite) => {
    setParent(p);
    const f = await parentToolsService.familyOf(p.id);
    setFamilyId(f?.id ?? "");
  };
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      wide
      title="New aid application"
      description="Entered by the office for a family. It starts as Submitted and goes through the usual review."
      confirm="Submit application"
      busy={create.isPending}
      disabled={!familyId || !Number(ask) || !reason.trim()}
      onConfirm={() =>
        create.mutate(
          { familyId, type, requestedPercent: askAs === "percent" ? Number(ask) : null, requestedAmount: askAs === "amount" ? Number(ask) : null, reason, members: Number(members), earningMembers: Number(earners), incomeBand: band, specialCircumstances: special },
          { onSuccess: (a) => { toast.success(`Application ${a.number} submitted.`); onClose(); navigate(`/parents/aid/${a.id}`); }, onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't submit.") },
        )
      }
    >
      {parent ? (
        <div className="flex items-center gap-3 rounded-control border border-border p-3">
          <PersonAvatar name={parent.name} src={parent.photo ?? undefined} size="md" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-fg">{parent.name}</p>
            <p className="truncate text-xs text-fg-muted">{parent.children.map((c) => `${c.firstName} · ${c.label}`).join(", ")}</p>
          </div>
          <button type="button" onClick={() => setParent(null)} className="rounded-pill px-2 py-1 text-xs font-medium text-primary hover:bg-primary-soft">Change</button>
        </div>
      ) : (
        <FormField label="Family" hint="Find a parent; the application covers all their children at the school.">
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" aria-hidden />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Parent name, phone or child's name" className="pl-9" aria-label="Find a parent" autoFocus />
            </div>
            {term.trim().length >= 2 && (
              <ul className="max-h-44 overflow-y-auto rounded-control border border-border">
                {(search.data ?? []).map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => void pick(p)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-muted focus-visible:bg-surface-muted focus-visible:outline-none">
                      <PersonAvatar name={p.name} src={p.photo ?? undefined} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-fg">{p.name}</span>
                        <span className="block truncate text-xs text-fg-muted">{p.children.map((c) => `${c.firstName} ${c.label}`).join(", ")}</span>
                      </span>
                    </button>
                  </li>
                ))}
                {search.data && !search.data.length && <li className="px-3 py-2 text-xs text-fg-muted">No parent found.</li>}
              </ul>
            )}
          </div>
        </FormField>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Type">
          <PremiumSelect aria-label="Type" value={type} onChange={(v) => setType(v as AidType)} options={TYPES} />
        </FormField>
        <FormField label="Asking for">
          <div className="flex gap-2">
            <SegmentedControl options={[{ value: "percent" as const, label: "%" }, { value: "amount" as const, label: "Rs / year" }]} value={askAs} onChange={setAskAs} ariaLabel="Ask as" semantics="radio" size="sm" />
            <Input type="number" min={1} value={ask} onChange={(e) => setAsk(e.target.value)} aria-label="Amount asked" className="flex-1" />
          </div>
        </FormField>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField label="People at home">
          <Input type="number" min={1} value={members} onChange={(e) => setMembers(e.target.value)} />
        </FormField>
        <FormField label="Earning">
          <Input type="number" min={0} value={earners} onChange={(e) => setEarners(e.target.value)} />
        </FormField>
        <FormField label="Income">
          <PremiumSelect aria-label="Household income" value={band} onChange={(v) => setBand(v as IncomeBand)} options={BANDS} />
        </FormField>
      </div>
      <FormField label="Reason">
        <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="In the family's words: what has changed and what support would help." />
      </FormField>
      <label className="flex items-center gap-2 text-sm text-fg">
        <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={special} onChange={(e) => setSpecial(e.target.checked)} />
        Special circumstances (illness, loss of a parent, disaster)
      </label>
    </ActionDialog>
  );
}

/* ── Aid rules ────────────────────────────────────────────────────────── */

export function AidRulesDrawer({ open, onClose, canEdit }: { open: boolean; onClose: () => void; canEdit: boolean }) {
  const format = useFormat();
  const rules = useAidRules();
  const [draft, setDraft] = useState<AidRules | null>(null);
  const [docs, setDocs] = useState("");
  useEffect(() => {
    if (open && rules.data) {
      setDraft(structuredClone(rules.data));
      setDocs(rules.data.requiredDocuments.join("\n"));
    }
  }, [open, rules.data]);
  const save = useToolWrite(parentToolsService.saveAidRules);
  const total = draft ? Object.values(draft.weights).reduce((n, w) => n + w, 0) : 0;
  return (
    <Drawer
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Aid Rules"
      description="How applications are scored, who decides, and the year's budget."
      widthClassName="max-w-lg"
      footer={
        canEdit ? (
          <div className="flex justify-end gap-2">
            <Button variant="ghost" shape="pill" onClick={onClose}>Cancel</Button>
            <Button shape="pill" disabled={!draft || save.isPending} onClick={() => draft && save.mutate({ ...draft, requiredDocuments: docs.split("\n") }, { onSuccess: () => { toast.success("Aid rules saved."); onClose(); }, onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't save.") })}>
              Save rules
            </Button>
          </div>
        ) : (
          <p className="text-xs text-fg-muted">Only the person who approves aid can change these rules.</p>
        )
      }
    >
      {draft && (
        <fieldset disabled={!canEdit} className="space-y-6 p-5">
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-fg">Scoring weights <span className="font-normal text-fg-muted">· total {total}</span></h3>
            {AID_CRITERIA.map((c) => (
              <div key={c.id} className="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-3">
                <div>
                  <p className="text-sm text-fg">{c.label}</p>
                  <p className="text-xs text-fg-muted">{c.help}</p>
                </div>
                <Input type="number" min={0} max={100} value={draft.weights[c.id]} onChange={(e) => setDraft({ ...draft, weights: { ...draft.weights, [c.id]: Number(e.target.value) } })} aria-label={`${c.label} weight`} />
              </div>
            ))}
          </section>
          <FormField label="Aid budget for the year (Rs)" hint={format.money(draft.budget * 100)}>
            <Input type="number" min={0} step={10000} value={draft.budget} onChange={(e) => setDraft({ ...draft, budget: Number(e.target.value) })} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Recommends">
              <PremiumSelect aria-label="Recommends" value={draft.recommendRole} onChange={(v) => setDraft({ ...draft, recommendRole: v })} options={Object.entries(ROLE_NAME).map(([value, label]) => ({ value, label }))} />
            </FormField>
            <FormField label="Approves">
              <PremiumSelect aria-label="Approves" value={draft.approveRole} onChange={(v) => setDraft({ ...draft, approveRole: v })} options={Object.entries(ROLE_NAME).map(([value, label]) => ({ value, label }))} />
            </FormField>
          </div>
          <p className="-mt-3 text-xs text-fg-muted">Always two different people: whoever recommends can&apos;t also approve.</p>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Applications open">
              <DateInput value={draft.window.from} onChange={(e) => setDraft({ ...draft, window: { ...draft.window, from: e.target.value } })} />
            </FormField>
            <FormField label="Close">
              <DateInput value={draft.window.to} onChange={(e) => setDraft({ ...draft, window: { ...draft.window, to: e.target.value } })} />
            </FormField>
          </div>
          <FormField label="Documents families must send" hint="One per line.">
            <Textarea rows={4} value={docs} onChange={(e) => setDocs(e.target.value)} />
          </FormField>
        </fieldset>
      )}
    </Drawer>
  );
}
