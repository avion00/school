import { useState } from "react";
import { Check, Coins, IdCard, Radio, RadioTower, ShieldAlert, X } from "lucide-react";

import { OutboxCard, TemplatesCard, TestSendCard } from "@/components/platform/settings/ChannelBits";
import { act, useOps } from "@/components/platform/settings/opsHooks";
import { PlatformField } from "@/components/platform/settings/PlatformField";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { useCanEditPlatformSection, usePlatformField } from "@/components/platform/settings/usePlatformSettings";
import { SettingsCard } from "@/components/settings/module/SettingRow";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { StatusChip } from "@/components/ui/StatusChip";
import { countSms } from "@/lib/communication/sms";
import { formatNumber, timeAgo } from "@/lib/format";
import { formatPaisa, smsCostRupees } from "@/lib/settings/platform/ops";
import { decideSenderId } from "@/services/platform/platformOpsService";
import type { SenderIdRequest } from "@/services/platform/platformOpsStore";
import { findSchool } from "@/services/platform/platformStore";

const STATUS = { pending: ["warning", "Waiting"], approved: ["success", "Approved"], rejected: ["neutral", "Rejected"] } as const;

/** What the price means, in a school's words. */
function PriceExample() {
  const paisa = usePlatformField("sms.costPerSms").value as number;
  const english = countSms("Dear parent, school will remain closed tomorrow due to heavy rain. Classes resume on Sunday.");
  const nepali = countSms("आदरणीय अभिभावक, भोलि भारी वर्षाका कारण विद्यालय बन्द रहनेछ। आइतबारदेखि कक्षा सुचारु हुनेछ।");
  const parents = 300;
  return (
    <div className="mt-3 grid gap-2 rounded-tile border border-border bg-surface-muted/50 p-3 text-xs text-fg-muted sm:grid-cols-2">
      <p>
        <span className="font-medium text-fg">English notice</span> ({english.length} characters, {english.segments} SMS) to {parents} parents: <span className="font-semibold text-fg">Rs {formatNumber(smsCostRupees(english.segments * parents, paisa))}</span>
      </p>
      <p>
        <span className="font-medium text-fg">Nepali notice</span> ({nepali.length} characters, {nepali.segments} SMS) to {parents} parents: <span className="font-semibold text-fg">Rs {formatNumber(smsCostRupees(nepali.segments * parents, paisa))}</span>
      </p>
    </div>
  );
}

function SenderIdRequests() {
  const { senderIds } = useOps();
  const canEdit = useCanEditPlatformSection("sms");
  const [deciding, setDeciding] = useState<{ request: SenderIdRequest; approve: boolean } | null>(null);
  const waiting = senderIds.filter((r) => r.status === "pending").length;
  const columns: DataTableColumn<SenderIdRequest>[] = [
    { key: "school", header: "School", card: "title", render: (r) => <span className="font-medium text-fg">{findSchool(r.schoolId)?.name ?? r.schoolId}</span>, sortValue: (r) => findSchool(r.schoolId)?.name ?? "" },
    { key: "id", header: "Sender ID", render: (r) => <span className="font-mono text-sm text-fg">{r.senderId}</span> },
    { key: "reason", header: "Why", render: (r) => <span className="line-clamp-2 text-xs text-fg-muted">{r.reason || "—"}</span>, showFrom: 820 },
    { key: "when", header: "Asked", render: (r) => <span className="whitespace-nowrap text-xs text-fg-muted">{timeAgo(r.requestedAt)}</span>, sortValue: (r) => r.requestedAt, showFrom: 640 },
    { key: "status", header: "Status", render: (r) => <StatusChip tone={STATUS[r.status][0]} dot>{STATUS[r.status][1]}</StatusChip> },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      render: (r) =>
        canEdit && r.status === "pending" ? (
          <div className="flex justify-end gap-1.5">
            <Button size="xs" variant="outline" onClick={() => setDeciding({ request: r, approve: false })}>
              <X aria-hidden />
              Reject
            </Button>
            <Button size="xs" onClick={() => setDeciding({ request: r, approve: true })}>
              <Check aria-hidden />
              Approve
            </Button>
          </div>
        ) : null,
    },
  ];
  return (
    <Card title="Sender ID requests" icon={IdCard} subtitle={waiting ? `${waiting} waiting for a decision.` : "Schools ask for their own name on SMS. Gateways usually approve within a day."} className="p-card" wrapHeader>
      <DataTable caption="Sender ID requests" columns={columns} rows={senderIds} rowKey={(r) => r.id} cardsOnPhone empty={{ title: "No requests", description: "Schools ask from Settings › Messaging." }} />
      <ConfirmDialog
        open={!!deciding}
        onOpenChange={(open) => !open && setDeciding(null)}
        icon={deciding?.approve ? Check : X}
        title={deciding ? `${deciding.approve ? "Approve" : "Reject"} “${deciding.request.senderId}”?` : ""}
        description={deciding ? (deciding.approve ? `${findSchool(deciding.request.schoolId)?.name}'s SMS will come from “${deciding.request.senderId}” from now on. Its School Admins are told.` : "The school keeps sending with its current sender ID.") : undefined}
        confirmLabel={deciding?.approve ? "Approve" : "Reject"}
        variant={deciding?.approve ? "default" : "danger"}
        onConfirm={() => {
          if (deciding) act(() => decideSenderId(deciding.request.id, deciding.approve), deciding.approve ? "Approved. The school can use it now." : "Request rejected.");
          setDeciding(null);
        }}
      />
    </Card>
  );
}

export function SmsSection() {
  const paisa = usePlatformField("sms.costPerSms").value as number;
  const fallback = usePlatformField("sms.fallbackProvider").value;
  return (
    <>
      <PlatformSectionHeading section="sms" />
      <SettingsCard title="Gateway" icon={RadioTower} subtitle="Keys are stored on the server; these are placeholders.">
        <PlatformField field="sms.provider" />
        <PlatformField field="sms.apiKey" />
        <PlatformField field="sms.baseUrl" mono />
        <div className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div>
            <p className="text-sm font-medium text-fg">Delivery reports</p>
            <p className="text-xs text-fg-muted">The gateway tells us when each SMS arrives.</p>
          </div>
          <StatusChip tone="success" dot>
            Receiving · last report 2 min ago
          </StatusChip>
        </div>
        <PlatformField field="sms.fallbackProvider" />
        {fallback !== "none" && <PlatformField field="sms.failover" />}
      </SettingsCard>
      <SettingsCard title="Sender ID" icon={Radio}>
        <PlatformField field="sms.senderId" mono />
      </SettingsCard>
      <SenderIdRequests />
      <SettingsCard title="Price and credits" icon={Coins} subtitle={`Each SMS part costs ${formatPaisa(paisa)}. New sends use the new price; earlier ones keep theirs.`}>
        <PlatformField field="sms.costPerSms" suffix="paisa">
          <PriceExample />
        </PlatformField>
        <div className="py-4">
          <p className="text-sm font-medium text-fg">How SMS are counted</p>
          <p className="mt-1 text-xs text-fg-muted">English: 160 characters in one SMS, 153 per part when longer. Nepali (Unicode): 70 characters in one SMS, 67 per part when longer.</p>
        </div>
        <PlatformField field="sms.lowCredit" />
      </SettingsCard>
      <TestSendCard channel="sms" label="Mobile number" placeholder="98XXXXXXXX" />
      <TemplatesCard channel="sms" />
      <OutboxCard channels={["sms"]} />
      <p className="flex items-center gap-2 text-xs text-fg-muted">
        <ShieldAlert aria-hidden className="h-4 w-4" />
        Daily and per-send caps are in Limits & Quotas. To stop all SMS at once, use the “SMS sending” kill switch in Feature Flags.
      </p>
    </>
  );
}
