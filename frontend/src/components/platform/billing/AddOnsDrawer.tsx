/** Add-ons: the extras sold on top of a plan. Edit a price, add one, or stop selling it. */
import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { ListItem, ListSkeleton } from "@/components/ui/ListItem";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { StatusChip } from "@/components/ui/StatusChip";
import { Money } from "@/components/platform/billing/BillingBits";
import { RECURRENCE_WORDS } from "@/components/platform/billing/meta";
import { usePlatformCan } from "@/components/platform/usePlatformCan";
import { useAddOns, useBillingActions } from "@/hooks/useBilling";
import { moneyInput, parseMoney } from "@/lib/finance/money";
import type { AddOnInput } from "@/services/platform/billingService";
import type { AddOn, AddOnType, Recurrence } from "@/types/billing";

const TYPES: { value: AddOnType; label: string }[] = [
  { value: "sms-pack", label: "SMS pack" },
  { value: "extra-students", label: "Extra students" },
  { value: "storage", label: "Storage" },
  { value: "branded-app", label: "Branded app" },
  { value: "device-integration", label: "Device integration" },
  { value: "onboarding", label: "Onboarding" },
  { value: "training", label: "Training" },
  { value: "custom", label: "Custom" },
];

const BLANK: AddOnInput = {
  name: "",
  type: "custom",
  price: 0,
  unit: "school",
  recurring: "yearly",
  status: "active",
};

function AddOnForm({
  value,
  onCancel,
}: {
  value: AddOnInput;
  onCancel: () => void;
}) {
  const { saveAddOn } = useBillingActions();
  const [draft, setDraft] = useState(value);
  const [price, setPrice] = useState(
    value.price ? moneyInput(value.price) : "",
  );
  const [confirming, setConfirming] = useState(false);
  const parsed = parseMoney(price);
  const priceChanged = !!value.id && parsed !== value.price;
  const save = () =>
    saveAddOn.mutate(
      { ...draft, price: parsed ?? 0 },
      {
        onSuccess: (a) => {
          toast.success(`${a.name} saved.`);
          onCancel();
        },
        onError: (e) => toast.error(e.message),
      },
    );
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsed === null || !draft.name.trim())
      return void toast.error("Enter a name and a price.");
    if (priceChanged) setConfirming(true);
    else save();
  };
  return (
    <form
      onSubmit={submit}
      className="space-y-3 rounded-tile border border-border p-4"
    >
      <FormField label="Name" required>
        <Input
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Type">
          <PremiumSelect
            value={draft.type}
            onChange={(v) => setDraft({ ...draft, type: v as AddOnType })}
            options={TYPES}
          />
        </FormField>
        <FormField label="Charged">
          <PremiumSelect
            value={draft.recurring}
            onChange={(v) => setDraft({ ...draft, recurring: v as Recurrence })}
            options={(Object.keys(RECURRENCE_WORDS) as Recurrence[]).map(
              (r) => ({ value: r, label: RECURRENCE_WORDS[r] }),
            )}
          />
        </FormField>
        <FormField label="Price (Rs)" required>
          <Input
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            aria-invalid={price !== "" && parsed === null}
          />
        </FormField>
        <FormField label="Unit" hint="pack, 50 GB, school…">
          <Input
            value={draft.unit}
            onChange={(e) => setDraft({ ...draft, unit: e.target.value })}
          />
        </FormField>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" shape="pill" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" shape="pill" loading={saveAddOn.isPending}>
          Save add-on
        </Button>
      </div>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Change this add-on's price?"
        description="Schools that have it pay the new price from their next renewal. The change is written to the platform audit log."
        confirmLabel="Change price"
        onConfirm={() => (setConfirming(false), save())}
      />
    </form>
  );
}

export function AddOnsDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const query = useAddOns();
  const canManage = usePlatformCan("platform.plans.manage");
  const { saveAddOn } = useBillingActions();
  const [editing, setEditing] = useState<AddOnInput | null>(null);
  const toggle = (a: AddOn) =>
    saveAddOn.mutate(
      { ...a, status: a.status === "active" ? "archived" : "active" },
      {
        onSuccess: (x) =>
          toast.success(
            x.status === "active"
              ? `${x.name} is on sale again.`
              : `${x.name} is no longer sold. Schools that have it keep it.`,
          ),
        onError: (e) => toast.error(e.message),
      },
    );
  return (
    <Drawer
      open={open}
      onOpenChange={(o) => (setEditing(null), onOpenChange(o))}
      title="Add-ons"
      description="Extras sold on top of any plan."
      widthClassName="sm:max-w-lg"
      headerAction={
        canManage && !editing ? (
          <Button size="sm" shape="pill" onClick={() => setEditing(BLANK)}>
            <Plus aria-hidden />
            New add-on
          </Button>
        ) : undefined
      }
    >
      <div className="p-5">
        {editing && !editing.id && (
          <AddOnForm value={editing} onCancel={() => setEditing(null)} />
        )}
        {!query.data ? (
          <ListSkeleton />
        ) : (
          <ul className="mt-2">
            {query.data.map((a) =>
              editing?.id === a.id ? (
                <li key={a.id} className="py-2">
                  <AddOnForm
                    value={editing}
                    onCancel={() => setEditing(null)}
                  />
                </li>
              ) : (
                <li key={a.id}>
                  <ListItem
                    divided
                    title={
                      <span className="flex items-center gap-2">
                        {a.name}
                        {a.status === "archived" && (
                          <StatusChip tone="neutral">Not sold</StatusChip>
                        )}
                      </span>
                    }
                    subtitle={
                      <>
                        <Money amount={a.price} />{" "}
                        {a.recurring === "one-time"
                          ? "one-time"
                          : `per ${a.recurring === "yearly" ? "year" : "month"}`}{" "}
                        · {a.unit}
                        {a.setupPrice ? (
                          <>
                            {" "}
                            + <Money amount={a.setupPrice} /> setup
                          </>
                        ) : null}
                      </>
                    }
                    trailing={
                      canManage && (
                        <div className="flex gap-1">
                          <Button
                            size="xs"
                            variant="ghost"
                            shape="pill"
                            onClick={() => setEditing({ ...a })}
                          >
                            <Pencil aria-hidden />
                            Edit
                          </Button>
                          <Button
                            size="xs"
                            variant="ghost"
                            shape="pill"
                            onClick={() => toggle(a)}
                          >
                            {a.status === "active"
                              ? "Stop selling"
                              : "Sell again"}
                          </Button>
                        </div>
                      )
                    }
                  />
                </li>
              ),
            )}
          </ul>
        )}
      </div>
    </Drawer>
  );
}
