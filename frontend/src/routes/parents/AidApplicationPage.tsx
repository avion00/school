import { useEffect, useState } from "react";
import { Check, Lock, X } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";

import { ActionDialog } from "@/components/academics/shared";
import { PageHeader } from "@/components/layout/PageHeader";
import { ScorePill } from "@/components/parents/aid/AidParts";
import { AID_STATUS, AID_TYPE, INCOME_BAND, ROLE_NAME } from "@/components/parents/aid/aidMeta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DateInput } from "@/components/ui/DateInput";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { useAidApplication, useAidPreview, useToolWrite } from "@/hooks/parents/useParentTools";
import { useFormat } from "@/hooks/useFormat";
import { cn } from "@/lib/utils";
import { parentToolsService } from "@/services/parentToolsService";
import type { AidCriterion, AidDecision } from "@/types/parents";

type Detail = NonNullable<Awaited<ReturnType<typeof parentToolsService.getAidApplication>>>;
const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "Couldn't save.");

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="text-sm font-medium text-fg">{children}</dd>
    </div>
  );
}

/** Parents › Financial Aid › one application: the form, the score, the family, the budget and the decision. */
export function AidApplicationPage() {
  const { id = "" } = useParams();
  const q = useAidApplication(id);
  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: "Financial Aid", to: "/parents/aid" }, { label: q.data?.number ?? "Application" }]}
        title={q.data ? `${q.data.familyName}` : "Application"}
        description={
          q.data ? (
            <span className="inline-flex flex-wrap items-center gap-2">
              {q.data.number} · {AID_TYPE[q.data.type]}
              <StatusChip tone={AID_STATUS[q.data.status].tone}>{AID_STATUS[q.data.status].label}</StatusChip>
              {q.data.awaitingApproval && <StatusChip tone="warning">Awaiting approval</StatusChip>}
            </span>
          ) : undefined
        }
      />
      <AsyncContent query={q} skeleton={<div className="grid gap-grid xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]"><Skeleton className="h-[36rem] rounded-card" /><Skeleton className="h-[36rem] rounded-card" /></div>} frame={(n) => <Card className="p-card">{n}</Card>}>
        {(d) => <Body d={d} />}
      </AsyncContent>
    </div>
  );
}

function Body({ d }: { d: Detail }) {
  const format = useFormat();
  const money = (rupees: number) => format.money(rupees * 100);
  const verify = useToolWrite(({ doc, status }: { doc: string; status: "verified" | "rejected" }) => parentToolsService.verifyDocument(d.id, doc, status));
  const score = useToolWrite(({ c, v }: { c: AidCriterion; v: number | null }) => parentToolsService.setScore(d.id, c, v));
  const decided = ["approved", "partially-approved", "rejected"].includes(d.status);
  const editable = !decided;

  return (
    <div className="grid gap-grid xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="space-y-grid">
        <Card title="Application" subtitle={d.submittedAt ? `Submitted ${format.date(d.submittedAt)} by ${d.parent.name}` : undefined}>
          <div className="space-y-5">
            <dl className="grid gap-4 sm:grid-cols-3">
              <Fact label="Asking for">{d.requestedPercent ? `${d.requestedPercent}% off tuition` : d.requestedAmount ? `${money(d.requestedAmount)} a year` : "—"}</Fact>
              <Fact label="Type">{AID_TYPE[d.type]}</Fact>
              <Fact label="Children">{d.children.map((c) => `${c.firstName} · ${c.label}`).join(", ")}</Fact>
            </dl>
            <div>
              <p className="text-xs text-fg-muted">In the family&apos;s words</p>
              <p className="mt-1 whitespace-pre-line text-sm text-fg">{d.reason}</p>
            </div>
            <dl className="grid gap-4 rounded-control bg-surface-muted p-4 sm:grid-cols-4">
              <Fact label="People at home">{d.household.members}</Fact>
              <Fact label="Earning">{d.household.earningMembers}</Fact>
              <Fact label="Income">
                {d.household.incomeBand ? (
                  INCOME_BAND[d.household.incomeBand]
                ) : (
                  <span className="inline-flex items-center gap-1 text-fg-muted" title="Needs permission to see sensitive details">
                    <Lock className="h-3.5 w-3.5" aria-hidden /> Hidden
                  </span>
                )}
              </Fact>
              <Fact label="Special circumstances">{d.specialCircumstances ? "Yes" : "No"}</Fact>
            </dl>
          </div>
        </Card>

        <Card title="Documents" subtitle={`${d.documents.filter((x) => x.status === "verified").length} of ${d.documents.length} checked`}>
          <ul className="divide-y divide-border">
            {d.documents.map((doc) => (
              <li key={doc.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1 text-sm text-fg">{doc.name}</span>
                <StatusChip tone={doc.status === "verified" ? "success" : doc.status === "rejected" ? "danger" : "neutral"}>{doc.status === "verified" ? "Checked" : doc.status === "rejected" ? "Not valid" : "Waiting"}</StatusChip>
                {editable && (
                  <span className="flex gap-1">
                    <Button size="sm" variant="ghost" shape="pill" aria-label={`Mark ${doc.name} as checked`} disabled={doc.status === "verified" || verify.isPending} onClick={() => verify.mutate({ doc: doc.id, status: "verified" }, { onError: fail })}>
                      <Check aria-hidden />
                    </Button>
                    <Button size="sm" variant="ghost" shape="pill" aria-label={`Mark ${doc.name} as not valid`} disabled={doc.status === "rejected" || verify.isPending} onClick={() => verify.mutate({ doc: doc.id, status: "rejected" }, { onError: fail })}>
                      <X aria-hidden />
                    </Button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Card>

        <Card title="History">
          <ol className="space-y-3">
            {d.history.map((h, i) => (
              <li key={i} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 text-sm">
                <span className="text-xs text-fg-muted">{format.date(h.at)}</span>
                <span className="text-fg">
                  {h.text} <span className="text-fg-muted">· {h.by}</span>
                </span>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <div className="space-y-grid">
        <Card title={<span className="flex items-center gap-2">Score <ScorePill score={d.rubric.total} parts={d.rubric.parts} /></span>} subtitle="A guide for the decision, not the decision itself">
          <ul className="space-y-3">
            {d.rubric.parts.map((p) => {
              const overridden = d.scoreOverrides[p.id] !== undefined;
              return (
                <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="flex items-center justify-between text-sm text-fg">
                      <span className="truncate">{p.label}</span>
                      <span className="text-xs text-fg-muted">{p.weight}%</span>
                    </p>
                    <ProgressBar value={p.score} max={10} tone={overridden ? "warning" : "brand-light"} label={`${p.label}: ${p.score} of 10`} />
                    {overridden && editable && (
                      <button type="button" onClick={() => score.mutate({ c: p.id, v: null }, { onError: fail })} className="text-xs text-primary hover:underline">
                        Changed by a reviewer · reset
                      </button>
                    )}
                  </div>
                  <PremiumSelect
                    aria-label={`${p.label} score`}
                    size="pill"
                    value={String(p.score)}
                    onChange={(v) => score.mutate({ c: p.id, v: Number(v) }, { onError: fail })}
                    disabled={!editable}
                    options={Array.from({ length: 11 }, (_, n) => ({ value: String(n), label: `${n} / 10` }))}
                  />
                </li>
              );
            })}
          </ul>
        </Card>

        <Card title="Family" subtitle={`Tuition ${money(d.family.yearlyFees)} a year`}>
          <ul className="space-y-2">
            {d.family.children.map((c) => (
              <li key={c.child.id} className="rounded-control border border-border p-3">
                <Link to={`/students/${c.child.id}`} className="text-sm font-medium text-fg hover:text-primary hover:underline">
                  {c.child.firstName} <span className="font-normal text-fg-muted">· {c.child.label}</span>
                </Link>
                <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <dt className="text-fg-muted">Fees due</dt>
                    <dd className={cn("font-semibold", c.due ? "text-danger" : "text-fg")}>{c.due ? money(c.due) : "None"}</dd>
                  </div>
                  <div>
                    <dt className="text-fg-muted">Attendance</dt>
                    <dd className="font-semibold text-fg">{format.percent(c.attendancePct)}</dd>
                  </div>
                  <div>
                    <dt className="text-fg-muted">Last result</dt>
                    <dd className="font-semibold text-fg">{c.resultPct === null ? "—" : `${c.resultPct}%`}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Budget">
          <div className="space-y-2">
            <ProgressBar value={Math.min(d.budget.after, d.budget.budget)} max={d.budget.budget} tone={d.budget.over ? "danger" : "brand"} label={`Budget after this request: ${money(d.budget.after)} of ${money(d.budget.budget)}`} />
            <p className="text-sm text-fg">
              {money(d.budget.used)} used of {money(d.budget.budget)}. {decided ? "" : <>This request would use <span className="font-semibold">{money(d.budget.asked)}</span>, leaving <span className={cn("font-semibold", d.budget.over && "text-danger")}>{money(d.budget.leftAfter)}</span>.</>}
            </p>
          </div>
        </Card>

        <DecisionPanel d={d} />
      </div>
    </div>
  );
}

/** Start review → recommend (first person) → approve (second person, applies the concession). */
function DecisionPanel({ d }: { d: Detail }) {
  const format = useFormat();
  const money = (rupees: number) => format.money(rupees * 100);
  const [as, setAs] = useState<"percent" | "amount">(d.decision?.amount && !d.decision.percent ? "amount" : "percent");
  const [value, setValue] = useState(String(d.decision?.percent || d.requestedPercent || d.decision?.amount || d.requestedAmount || ""));
  const [from, setFrom] = useState(d.decision?.validFrom ?? "2025-12-01");
  const [to, setTo] = useState(d.decision?.validTo ?? "2026-03-31");
  const [conditions, setConditions] = useState(d.decision?.conditions.join("\n") ?? "");
  const [note, setNote] = useState("");
  const [dialog, setDialog] = useState<null | "approve" | "info" | "reject">(null);
  const [reason, setReason] = useState("");
  const [items, setItems] = useState<string[]>([]);
  useEffect(() => {
    setValue(String(d.decision?.percent || d.requestedPercent || d.decision?.amount || d.requestedAmount || ""));
  }, [d.id, d.decision, d.requestedPercent, d.requestedAmount]);

  const percent = as === "percent" ? Number(value) || 0 : 0;
  const amount = as === "amount" ? Number(value) || 0 : 0;
  const preview = useAidPreview(d.id, percent, amount);
  const decision: AidDecision = { percent, amount, validFrom: from, validTo: to, conditions: conditions.split("\n").map((c) => c.trim()).filter(Boolean) };

  const start = useToolWrite(parentToolsService.startReview);
  const recommend = useToolWrite(() => parentToolsService.recommend(d.id, decision, note));
  const approve = useToolWrite(() => parentToolsService.approveAid(d.id, decision));
  const reject = useToolWrite(() => parentToolsService.rejectAid(d.id, reason));
  const ask = useToolWrite(() => parentToolsService.askForInfo(d.id, items, reason));
  const decided = ["approved", "partially-approved", "rejected"].includes(d.status);
  const recommended = d.reviewers.find((r) => r.step === "recommend" && r.decision === "recommended");

  if (decided) {
    return (
      <Card title="Decision">
        {d.decision && d.status !== "rejected" ? (
          <div className="space-y-2 text-sm">
            <p className="text-fg">
              <span className="font-semibold">{d.decision.percent}% off tuition</span> · {money(d.decision.amount)} a year, {format.date(d.decision.validFrom)} – {format.date(d.decision.validTo)}
            </p>
            {d.decision.conditions.length > 0 && <p className="text-fg-muted">Conditions: {d.decision.conditions.join("; ")}</p>}
            <p className="text-fg-muted">{d.concessionId ? "Applied in Fees as a concession." : "Decided before aid was linked to Fees; the concession was set up by hand."}</p>
          </div>
        ) : (
          <p className="text-sm text-fg">Not approved. The family has been told why.</p>
        )}
        <ul className="mt-4 space-y-1 text-xs text-fg-muted">
          {d.reviewers.map((r, i) => (
            <li key={i}>
              {r.step === "recommend" ? "Recommended" : r.decision === "rejected" ? "Declined" : "Approved"} by {r.name}
              {r.at ? ` · ${format.date(r.at)}` : ""}
            </li>
          ))}
        </ul>
      </Card>
    );
  }

  return (
    <Card title="Decision" subtitle={`${ROLE_NAME[d.rules.recommendRole] ?? d.rules.recommendRole} recommends · ${ROLE_NAME[d.rules.approveRole] ?? d.rules.approveRole} approves`}>
      <div className="space-y-4">
        {recommended && (
          <p className="rounded-control bg-primary-soft/60 px-3 py-2 text-sm text-fg">
            Recommended by <span className="font-semibold">{recommended.name}</span>
            {recommended.at ? ` on ${format.date(recommended.at)}` : ""}. Waiting for a second person to approve.
          </p>
        )}
        {(d.status === "submitted" || d.status === "needs-info") && (
          <Button className="w-full" shape="pill" disabled={start.isPending} onClick={() => start.mutate(d.id, { onSuccess: () => toast.success("Taken for review."), onError: fail })}>
            Start review
          </Button>
        )}
        {d.status === "under-review" && (
          <>
            <FormField label="Support">
              <div className="flex gap-2">
                <SegmentedControl options={[{ value: "percent" as const, label: "%" }, { value: "amount" as const, label: "Rs / year" }]} value={as} onChange={setAs} ariaLabel="Support as" semantics="radio" size="sm" />
                <Input type="number" min={1} value={value} onChange={(e) => setValue(e.target.value)} aria-label="Support" className="flex-1" />
              </div>
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="From">
                <DateInput value={from} onChange={(e) => setFrom(e.target.value)} />
              </FormField>
              <FormField label="Until">
                <DateInput value={to} onChange={(e) => setTo(e.target.value)} />
              </FormField>
            </div>
            <FormField label="Conditions" hint="Optional. One per line, e.g. attendance above 85%.">
              <Textarea rows={2} value={conditions} onChange={(e) => setConditions(e.target.value)} />
            </FormField>
            {preview.data && (
              <dl className="grid grid-cols-3 gap-2 rounded-control border border-border p-3 text-xs">
                <div>
                  <dt className="text-fg-muted">Each invoice now</dt>
                  <dd className="font-semibold tabular text-fg">{money(preview.data.perInvoice.before)}</dd>
                </div>
                <div>
                  <dt className="text-fg-muted">Off</dt>
                  <dd className="font-semibold tabular text-success">−{money(preview.data.perInvoice.off)}</dd>
                </div>
                <div>
                  <dt className="text-fg-muted">They pay</dt>
                  <dd className="font-semibold tabular text-fg">{money(preview.data.perInvoice.after)}</dd>
                </div>
                {preview.data.budget.over && <p className="col-span-3 text-danger">This goes over the year&apos;s aid budget by {money(-preview.data.budget.leftAfter)}.</p>}
              </dl>
            )}
            {!recommended && (
              <FormField label="Note for the approver" hint="Optional.">
                <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
              </FormField>
            )}
            <div className="flex flex-wrap gap-2">
              {d.can.approve ? (
                <Button shape="pill" className="flex-1" disabled={!percent && !amount} onClick={() => setDialog("approve")}>
                  Approve and apply
                </Button>
              ) : d.can.recommend ? (
                <Button shape="pill" className="flex-1" disabled={(!percent && !amount) || recommend.isPending} onClick={() => recommend.mutate(undefined, { onSuccess: () => toast.success("Recommended. The approver has been told."), onError: fail })}>
                  Recommend
                </Button>
              ) : null}
            </div>
            {!d.can.approve && !d.can.recommend && d.can.why && <p className="text-xs text-fg-muted">{d.can.why}</p>}
          </>
        )}
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          <Button size="sm" variant="outline" shape="pill" onClick={() => { setItems([]); setReason(""); setDialog("info"); }}>
            Needs info
          </Button>
          <Button size="sm" variant="ghost" shape="pill" className="text-danger" onClick={() => { setReason(""); setDialog("reject"); }}>
            Don&apos;t approve
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={dialog === "approve"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={`Approve aid for the ${d.familyName}?`}
        confirmLabel="Approve and apply"
        loading={approve.isPending}
        onConfirm={() => approve.mutate(undefined, { onSuccess: () => { toast.success("Approved. The concession is in Fees and the family has been told."); setDialog(null); }, onError: fail })}
        description={
          preview.data ? (
            <span className="block space-y-1">
              <span className="block">
                {preview.data.percent}% off tuition for {d.children.map((c) => c.firstName).join(" and ")}: {money(preview.data.yearly.off)} a year, {format.date(from)} – {format.date(to)}.
              </span>
              <span className="block">Each invoice goes from {money(preview.data.perInvoice.before)} to {money(preview.data.perInvoice.after)}. A concession is created in Fees and the family gets a message.</span>
            </span>
          ) : (
            "A concession is created in Fees and the family gets a message."
          )
        }
      />
      <ActionDialog
        open={dialog === "info"}
        onClose={() => setDialog(null)}
        title="Ask the family for more"
        description="They get a message with this checklist; the application waits in Needs info."
        confirm="Send"
        busy={ask.isPending}
        disabled={!items.length && !reason.trim()}
        onConfirm={() => ask.mutate(undefined, { onSuccess: () => { toast.success("Message sent to the family."); setDialog(null); }, onError: fail })}
      >
        <ul className="space-y-1.5">
          {d.rules.requiredDocuments.map((doc) => (
            <li key={doc}>
              <label className="flex items-center gap-2 text-sm text-fg">
                <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={items.includes(doc)} onChange={(e) => setItems((cur) => (e.target.checked ? [...cur, doc] : cur.filter((x) => x !== doc)))} />
                {doc}
              </label>
            </li>
          ))}
        </ul>
        <FormField label="Anything else">
          <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="A letter from the employer about the job loss" />
        </FormField>
      </ActionDialog>
      <ActionDialog
        open={dialog === "reject"}
        onClose={() => setDialog(null)}
        danger
        title="Don't approve this application?"
        description="The family gets a message with your reason. This can't be undone."
        confirm="Don't approve"
        busy={reject.isPending}
        disabled={!reason.trim()}
        onConfirm={() => reject.mutate(undefined, { onSuccess: () => { toast.success("Decided. The family has been told."); setDialog(null); }, onError: fail })}
      >
        <FormField label="Reason">
          <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="This year's budget is fully used; please apply again in March." />
        </FormField>
      </ActionDialog>
    </Card>
  );
}
