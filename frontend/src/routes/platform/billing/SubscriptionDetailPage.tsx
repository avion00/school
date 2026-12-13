/** Plans & Billing › one subscription: price, usage, add-ons, history, and what can be changed. */
import { useState } from "react";
import { Ban, Building2, CalendarPlus, ChevronDown, History, Lightbulb, MoreHorizontal, Percent, Play, Puzzle, ReceiptText, Repeat, Tag, Undo2, Wallet, XCircle } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DateInput } from "@/components/ui/DateInput";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Dropdown } from "@/components/ui/Dropdown";
import { EmptyState } from "@/components/ui/EmptyState";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { ListItem } from "@/components/ui/ListItem";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatGroup } from "@/components/ui/StatGroup";
import { Switch } from "@/components/ui/switch";
import { Timeline } from "@/components/ui/Timeline";
import { ReasonDialog } from "@/components/finance/FinanceBits";
import { BillingPage } from "@/components/platform/billing/BillingPage";
import { AmountRow, Fact, Money, UsageMeter } from "@/components/platform/billing/BillingBits";
import { ChangePlanDrawer } from "@/components/platform/billing/ChangePlanDrawer";
import { SubscriptionLedgerCard } from "@/components/platform/billing/SubscriptionLedgerCard";
import { STATUS_LABEL, billingPaths, cycleWord } from "@/components/platform/billing/meta";
import { useCodeGate } from "@/components/platform/useCodeGate";
import { usePlatformCan } from "@/components/platform/usePlatformCan";
import { useAddOns, useBillingActions, useSubscription } from "@/hooks/useBilling";
import { vatOn } from "@/lib/billing/pricing";
import type { UsageSuggestion } from "@/lib/billing/usage";
import { moneyInput, parseMoney, rs } from "@/lib/finance/money";
import { formatDate, formatMoney } from "@/lib/format";
import type { SubscriptionDetail } from "@/services/platform/billingService";

type DialogKind = "suspend" | "reactivate" | "cancel" | "resume" | "trial" | "discount" | "price" | null;

const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

export function SubscriptionDetailPage() {
  const { id = "" } = useParams();
  const query = useSubscription(id);
  const d = query.data;
  if (query.isPending && !d) return <PageSkeleton variant="detail" />;
  if (!d) {
    return (
      <BillingPage title="Subscription" crumbs={[{ label: "Subscriptions", to: billingPaths.subscriptions() }, { label: "Not found" }]}>
        <Card>
          <EmptyState icon={ReceiptText} title="That subscription doesn't exist" />
        </Card>
      </BillingPage>
    );
  }
  return <Detail d={d} />;
}

function Detail({ d }: { d: SubscriptionDetail }) {
  const canManage = usePlatformCan("platform.subscriptions.manage");
  const actions = useBillingActions();
  const gate = useCodeGate();
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [changing, setChanging] = useState<{ planId?: string } | null>(null);
  const sub = d.subscription;
  const ended = d.status === "cancelled";
  const close = () => setDialog(null);
  const done = (text: string) => () => (close(), toast.success(text));
  const fail = (e: unknown) => toast.error(message(e));

  const menu = [
    ...(d.status === "trial" ? [{ value: "trial", label: "Extend trial", icon: CalendarPlus }] : []),
    { value: "discount", label: d.discountLabel ? "Change discount" : "Apply discount", icon: Percent },
    { value: "price", label: sub.priceOverride ? "Change negotiated price" : "Set negotiated price", icon: Tag },
    ...(d.status === "suspended" ? [{ value: "reactivate", label: "Reactivate", icon: Play }] : ended ? [] : [{ value: "suspend", label: "Suspend school", icon: Ban }]),
    ...(ended || d.cancelAtPeriodEnd ? [{ value: "resume", label: ended ? "Restart subscription" : "Withdraw cancellation", icon: Undo2 }] : [{ value: "cancel", label: "Cancel subscription", icon: XCircle }]),
  ];

  const q = d.quote;
  const vat = q ? vatOn(q.total) : 0;

  return (
    <BillingPage
      title={d.schoolName}
      description={`${d.planName} · ${cycleWord(d.cycle).toLowerCase()}${d.district ? ` · ${d.district}` : ""}`}
      crumbs={[{ label: "Plans & Billing", to: billingPaths.overview() }, { label: "Subscriptions", to: billingPaths.subscriptions() }, { label: d.schoolName }]}
      actions={
        <>
          {d.tenant && d.school && (
            <Button asChild variant="outline" shape="pill">
              <Link to={`/platform/schools/${d.schoolId}`}>
                <Building2 aria-hidden />
                Open school
              </Link>
            </Button>
          )}
          {canManage && (
            <>
              <Dropdown
                label="More actions"
                onSelect={(v) => setDialog(v as DialogKind)}
                items={menu}
                trigger={
                  <Button variant="outline" shape="pill">
                    <MoreHorizontal aria-hidden />
                    More
                    <ChevronDown aria-hidden />
                  </Button>
                }
              />
              {!ended && (
                <Button shape="pill" onClick={() => setChanging({})}>
                  <Repeat aria-hidden />
                  Change plan
                </Button>
              )}
            </>
          )}
        </>
      }
    >
      {d.status === "suspended" && (
        <Callout tone="danger" title="This school is suspended">
          Nobody at the school can sign in. {d.balance ? `${formatMoney(d.balance)} is unpaid.` : ""} Reactivating gives access back at once.
        </Callout>
      )}
      {(d.status === "past-due" || d.status === "grace") && (
        <Callout tone="warning" title={d.status === "grace" ? "In the grace period" : "Payment overdue"}>
          The renewal of {formatDate(sub.dueSince ?? sub.currentPeriodEnd)} is unpaid ({formatMoney(d.balance)}). The school is suspended automatically when the grace period ends.
        </Callout>
      )}
      {d.cancelAtPeriodEnd && !ended && <Callout tone="warning">Cancels on {formatDate(sub.currentPeriodEnd)}. The school keeps access until then.</Callout>}

      <Card className="p-card">
        <StatGroup
          items={[
            { label: "Status", value: STATUS_LABEL[d.status], hint: d.status === "suspended" || d.status === "cancelled" ? "Nobody at the school can sign in" : d.cancelAtPeriodEnd ? "Cancels at the period end" : d.autoRenew ? "Renews automatically" : "Won't renew automatically" },
            { label: d.cycle === "yearly" ? "Price per year" : "Price per month", value: q?.custom ? "Custom" : formatMoney(d.amount), hint: `${formatMoney(d.annual)} a year, before VAT` },
            { label: d.status === "trial" ? "Trial ends" : "Renews", value: d.status === "trial" ? (d.trialEndsAt ? formatDate(d.trialEndsAt) : "—") : d.renewal ? formatDate(d.renewal) : "—", hint: d.daysLeft !== null && d.daysLeft >= 0 ? `${d.daysLeft} days left` : undefined },
            { label: "Balance", value: formatMoney(d.balance), hint: d.balance ? "Unpaid, VAT included" : "Nothing owed" },
          ]}
        />
      </Card>

      <div className="grid gap-grid xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-grid">
          <Card title="Subscription" icon={ReceiptText}>
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Fact label="Plan">{d.planName}</Fact>
              <Fact label="Billing cycle">{cycleWord(d.cycle)}</Fact>
              <Fact label="Customer since">{formatDate(sub.startedAt)}</Fact>
              <Fact label="Current period">{d.status === "trial" ? "On trial" : `${formatDate(sub.currentPeriodStart)} – ${formatDate(sub.currentPeriodEnd)}`}</Fact>
              <Fact label="Discount">{d.discountLabel ? `${d.discountLabel}${sub.discount.until ? ` until ${formatDate(sub.discount.until)}` : ""}` : "None"}</Fact>
              <Fact label="Negotiated price">{sub.priceOverride ? `${formatMoney(sub.priceOverride)} / year` : "Plan price"}</Fact>
              <Fact label="Contact">{d.customer ? `${d.customer.contactName} · ${d.customer.contactPhone}` : "—"}</Fact>
              {sub.notes && <Fact label="Notes">{sub.notes}</Fact>}
            </dl>
            {!ended && (
              <div className="mt-5 flex items-center justify-between gap-3 border-t border-border pt-4">
                <div>
                  <p className="text-sm font-medium text-fg">Renew automatically</p>
                  <p className="text-xs text-fg-muted">An invoice is raised before each renewal.</p>
                </div>
                <Switch
                  checked={d.autoRenew}
                  disabled={!canManage || d.cancelAtPeriodEnd}
                  aria-label="Renew automatically"
                  onCheckedChange={(autoRenew) => actions.setAutoRenew.mutate({ subscriptionId: d.id, autoRenew }, { onSuccess: () => toast.success(autoRenew ? "Renews automatically." : "Won't renew automatically."), onError: fail })}
                />
              </div>
            )}
          </Card>

          <Card title="Price breakdown" icon={Wallet} subtitle={`Per ${d.cycle === "yearly" ? "year" : "month"}, at today's usage`}>
            {!q ? (
              <EmptyState compact title="No price" />
            ) : q.custom ? (
              <Callout tone="info">This plan has no list price. Set the school's negotiated yearly price from More › Set negotiated price.</Callout>
            ) : (
              <div className="space-y-2">
                {q.lines
                  .filter((l) => l.kind !== "one-time")
                  .map((l) => (
                    <AmountRow key={l.label} label={l.label} amount={<Money amount={l.amount} />} tone={l.amount < 0 ? "success" : undefined} />
                  ))}
                <div className="space-y-2 border-t border-border pt-2">
                  <AmountRow label="Subtotal" amount={<Money amount={q.total} />} />
                  <AmountRow label="VAT 13%" amount={<Money amount={vat} />} />
                  <AmountRow strong label="Total per period" amount={<Money amount={q.total + vat} />} />
                </div>
                {q.oneTime > 0 && <p className="pt-1 text-xs text-fg-muted">Plus {formatMoney(q.oneTime)} one-time (setup), charged with the first invoice.</p>}
              </div>
            )}
          </Card>

          <AddOnsCard d={d} canManage={canManage && !ended} />

          <SubscriptionLedgerCard schoolId={sub.schoolId} invoices={d.invoices} payments={d.payments} credit={sub.creditBalance ?? 0} />
        </div>

        <div className="space-y-grid">
          <Card title="Usage" icon={Lightbulb} subtitle={d.tenant ? "Live from the school" : "Last reported"}>
            <div className="space-y-4">
              {d.usage.map((u) => (
                <UsageMeter key={u.key} item={u} />
              ))}
            </div>
            {d.suggestions.length > 0 && (
              <div className="mt-5 space-y-2 border-t border-border pt-4">
                <p className="text-xs font-medium uppercase tracking-wide text-fg-muted">Suggested</p>
                {d.suggestions.map((s) => (
                  <Suggestion key={s.text} s={s} d={d} disabled={!canManage || ended} onUpgrade={(planId) => setChanging({ planId })} />
                ))}
              </div>
            )}
          </Card>
          <Card title="History" icon={History}>
            <Timeline
              items={[...sub.history].reverse().map((h) => ({
                id: h.id,
                title: h.text,
                description: `${h.by}${h.amount ? ` · ${h.amount < 0 ? "credit " : ""}${formatMoney(Math.abs(h.amount))}` : ""}`,
                meta: formatDate(h.at),
                tone: h.type === "suspended" ? "danger" : h.type === "reactivated" || h.type === "created" ? "success" : h.type === "plan-changed" ? "brand" : "neutral",
              }))}
            />
          </Card>
        </div>
      </div>

      <ChangePlanDrawer subscriptionId={d.id} initialPlanId={changing?.planId} open={!!changing} onOpenChange={(o) => !o && setChanging(null)} />
      {gate.dialog}

      <ReasonDialog
        open={dialog === "suspend"}
        onOpenChange={(o) => !o && close()}
        danger
        title={`Suspend ${d.schoolName}?`}
        description="Nobody at the school can sign in until it is reactivated. Their records are kept."
        confirmLabel="Continue"
        suggestions={["Renewal unpaid after the grace period", "Asked by the school", "Breach of terms"]}
        onConfirm={(reason) => {
          close();
          gate.ask(`Suspend ${d.schoolName}`, () => actions.suspend.mutate({ subscriptionId: d.id, reason }, { onSuccess: () => toast.success(`${d.schoolName} is suspended.`), onError: fail }));
        }}
      />
      <ConfirmDialog
        open={dialog === "reactivate"}
        onOpenChange={(o) => !o && close()}
        icon={Play}
        title={`Reactivate ${d.schoolName}?`}
        description={d.balance ? `${formatMoney(d.balance)} is still unpaid; the invoice stays open. The school's people can sign in again at once.` : "The school's people can sign in again at once."}
        confirmLabel="Reactivate"
        loading={actions.reactivate.isPending}
        onConfirm={() => actions.reactivate.mutate(d.id, { onSuccess: done(`${d.schoolName} is active again.`), onError: fail })}
      />
      <ReasonDialog
        open={dialog === "cancel"}
        onOpenChange={(o) => !o && close()}
        danger
        title={`Cancel ${d.schoolName}'s subscription?`}
        description={d.status === "trial" ? "The trial ends now and the school loses access." : `It ends on ${formatDate(sub.currentPeriodEnd)}; the school keeps access until then.`}
        confirmLabel="Cancel subscription"
        loading={actions.cancel.isPending}
        suggestions={["Moving to another system", "School closing or merging", "Too expensive"]}
        onConfirm={(reason) => actions.cancel.mutate({ subscriptionId: d.id, reason }, { onSuccess: done("Subscription cancelled."), onError: fail })}
      />
      <ConfirmDialog
        open={dialog === "resume"}
        onOpenChange={(o) => !o && close()}
        icon={Undo2}
        title={ended ? "Restart this subscription?" : "Withdraw the cancellation?"}
        description={ended ? `A new ${d.cycle} period starts today on ${d.planName}, and the school gets access back.` : "The subscription renews as usual."}
        confirmLabel={ended ? "Restart" : "Withdraw"}
        loading={actions.resume.isPending}
        onConfirm={() => actions.resume.mutate(d.id, { onSuccess: done(ended ? "Subscription restarted." : "It renews as usual."), onError: fail })}
      />
      <ExtendTrialDialog open={dialog === "trial"} onClose={close} d={d} />
      <DiscountDialog open={dialog === "discount"} onClose={close} d={d} />
      <ReasonDialog
        open={dialog === "price"}
        onOpenChange={(o) => !o && close()}
        title="Negotiated yearly price"
        description={`Replaces ${d.planName}'s list price for this school, extra students included. Applies from the next invoice.`}
        confirmLabel="Continue"
        amount={{ label: "Price per year (Rs)", initial: sub.priceOverride ?? d.plan?.pricing.yearlyPrice ?? 0, max: rs(10_00_00_000) }}
        onConfirm={(reason, price) => {
          close();
          gate.ask(`Set ${d.schoolName}'s price to ${formatMoney(price)} a year (${reason})`, () => actions.setPriceOverride.mutate({ subscriptionId: d.id, price }, { onSuccess: () => toast.success("Price saved."), onError: fail }));
        }}
      />
    </BillingPage>
  );
}

function Suggestion({ s, d, disabled, onUpgrade }: { s: UsageSuggestion; d: SubscriptionDetail; disabled: boolean; onUpgrade: (planId: string) => void }) {
  const { setAddOn } = useBillingActions();
  const apply = () => {
    if (s.kind === "upgrade" && s.planId) return onUpgrade(s.planId);
    const addOnId = s.kind === "extra-students" ? "addon-extra-students" : s.addOnId!;
    const qty = (d.subscription.addOns.find((a) => a.addOnId === addOnId)?.qty ?? 0) + (s.qty ?? 1);
    setAddOn.mutate({ subscriptionId: d.id, addOnId, qty }, { onSuccess: () => toast.success(`${s.text}: done.`), onError: (e) => toast.error(e.message) });
  };
  return (
    <div className="flex items-center justify-between gap-3 rounded-tile bg-surface-muted/60 px-3 py-2">
      <span className="text-sm text-fg">{s.text}</span>
      <Button size="xs" variant="outline-primary" shape="pill" disabled={disabled} loading={setAddOn.isPending} onClick={apply}>
        {s.kind === "upgrade" ? "Review" : "Add"}
      </Button>
    </div>
  );
}

function AddOnsCard({ d, canManage }: { d: SubscriptionDetail; canManage: boolean }) {
  const catalogue = useAddOns().data ?? [];
  const { setAddOn } = useBillingActions();
  const [adding, setAdding] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const available = catalogue.filter((a) => a.status === "active" && !d.addOns.some((x) => x.addOn.id === a.id));
  const fail = (e: unknown) => toast.error(message(e));
  const removingAddOn = d.addOns.find((a) => a.addOn.id === removing)?.addOn;
  return (
    <Card title="Add-ons" icon={Puzzle}>
      {d.addOns.length ? (
        <ul>
          {d.addOns.map(({ addOn, qty }) => (
            <li key={addOn.id}>
              <ListItem
                divided
                title={addOn.name}
                subtitle={
                  <>
                    <Money amount={addOn.price} /> {addOn.recurring === "one-time" ? "one-time" : `per ${addOn.recurring === "yearly" ? "year" : "month"}`} · {addOn.unit}
                  </>
                }
                trailing={
                  canManage ? (
                    <div className="flex items-center gap-2">
                      <NumberStepper label={`${addOn.name} quantity`} value={qty} min={1} max={10_000} step={addOn.type === "extra-students" ? 50 : 1} onChange={(v) => setAddOn.mutate({ subscriptionId: d.id, addOnId: addOn.id, qty: v }, { onError: fail })} />
                      <Button size="xs" variant="ghost" shape="pill" onClick={() => setRemoving(addOn.id)}>
                        Remove
                      </Button>
                    </div>
                  ) : (
                    <span className="text-sm tabular text-fg">× {qty}</span>
                  )
                }
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-fg-muted">No add-ons.</p>
      )}
      {canManage && available.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
          <PremiumSelect className="min-w-[14rem] flex-1" value={adding} onChange={setAdding} placeholder="Choose an add-on" options={available.map((a) => ({ value: a.id, label: `${a.name} · ${formatMoney(a.price)}` }))} />
          <Button
            shape="pill"
            variant="outline-primary"
            disabled={!adding}
            loading={setAddOn.isPending}
            onClick={() => setAddOn.mutate({ subscriptionId: d.id, addOnId: adding, qty: catalogue.find((a) => a.id === adding)?.type === "extra-students" ? 100 : 1 }, { onSuccess: () => (setAdding(""), toast.success("Add-on added.")), onError: fail })}
          >
            Add
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        variant="danger"
        title={`Remove ${removingAddOn?.name ?? "this add-on"}?`}
        description="It stops at once; what it added to the school's limits goes too."
        confirmLabel="Remove"
        onConfirm={() => removing && setAddOn.mutate({ subscriptionId: d.id, addOnId: removing, qty: 0 }, { onSuccess: () => (setRemoving(null), toast.success("Add-on removed.")), onError: fail })}
      />
    </Card>
  );
}

function ExtendTrialDialog({ open, onClose, d }: { open: boolean; onClose: () => void; d: SubscriptionDetail }) {
  const { extendTrial } = useBillingActions();
  const [days, setDays] = useState(14);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      icon={CalendarPlus}
      title="Extend the trial"
      description={`Now ends ${d.trialEndsAt ? formatDate(d.trialEndsAt) : "—"}.`}
      confirmLabel={`Extend by ${days} days`}
      loading={extendTrial.isPending}
      onConfirm={() => extendTrial.mutate({ subscriptionId: d.id, days }, { onSuccess: () => (onClose(), toast.success(`Trial extended by ${days} days.`)), onError: (e) => toast.error(e.message) })}
    >
      <FormField label="Days">
        <NumberStepper label="Days" value={days} min={1} max={90} step={1} onChange={setDays} />
      </FormField>
    </ConfirmDialog>
  );
}

function DiscountDialog({ open, onClose, d }: { open: boolean; onClose: () => void; d: SubscriptionDetail }) {
  const { applyDiscount } = useBillingActions();
  const current = d.subscription.discount;
  const [kind, setKind] = useState<"percent" | "amount">(current.amount ? "amount" : "percent");
  const [text, setText] = useState(current.percent ? String(current.percent) : current.amount ? moneyInput(current.amount) : "");
  const [until, setUntil] = useState(current.until ?? "");
  const percent = Number(text);
  const amount = parseMoney(text);
  const valid = kind === "percent" ? Number.isFinite(percent) && percent > 0 && percent <= 100 : amount !== null && amount > 0;
  const submit = (discount: Parameters<typeof applyDiscount.mutate>[0]["discount"]) =>
    applyDiscount.mutate({ subscriptionId: d.id, discount }, { onSuccess: () => (onClose(), toast.success(discount.percent || discount.amount ? "Discount saved." : "Discount removed.")), onError: (e) => toast.error(e.message) });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>Discount for {d.schoolName}</DialogTitle>
          <DialogDescription>Applies to the recurring price (plan, extra students and recurring add-ons) from the next invoice.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <SegmentedControl ariaLabel="Discount type" semantics="radio" value={kind} onChange={(v) => (setKind(v as "percent" | "amount"), setText(""))} options={[{ value: "percent", label: "Percent" }, { value: "amount", label: "Fixed amount per year" }]} />
          <FormField label={kind === "percent" ? "Percent off" : "Rs off per year"} required>
            <Input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} aria-invalid={!!text && !valid} />
          </FormField>
          <FormField label="Until" hint="Leave empty for no end date.">
            <DateInput value={until} onChange={(e) => setUntil(e.target.value)} />
          </FormField>
        </div>
        <DialogFooter className="gap-2">
          {(current.percent || current.amount) && (
            <Button variant="ghost" shape="pill" className="mr-auto" onClick={() => submit({})}>
              Remove discount
            </Button>
          )}
          <Button variant="outline" shape="pill" onClick={onClose}>
            Cancel
          </Button>
          <Button shape="pill" disabled={!valid} loading={applyDiscount.isPending} onClick={() => submit(kind === "percent" ? { percent, until: until || undefined } : { amount: amount!, until: until || undefined })}>
            Save discount
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
