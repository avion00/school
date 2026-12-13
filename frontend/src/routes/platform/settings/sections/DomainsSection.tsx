import { useState } from "react";
import { Check, Copy, Globe2, Info, Link2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { PlatformField } from "@/components/platform/settings/PlatformField";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { useCanEditPlatformSection, usePlatformField, usePlatformSettingsState } from "@/components/platform/settings/usePlatformSettings";
import { SettingsCard } from "@/components/settings/module/SettingRow";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { StatusChip } from "@/components/ui/StatusChip";
import { timeAgo } from "@/lib/format";
import { addDomain, dnsRecords, removeDomain, verifyDomain } from "@/services/platform/platformSettingsService";
import type { CustomDomain } from "@/services/platform/platformSettingsStore";
import { platformState } from "@/services/platform/platformStore";

const STATUS = { pending: ["warning", "Pending DNS"], verified: ["success", "Verified"], failed: ["danger", "Failed"] } as const;
const SSL = { waiting: ["neutral", "Waiting"], active: ["success", "Active"], failed: ["danger", "Failed"] } as const;

function schoolUrl(pattern: string, base: string, slug: string) {
  return pattern.replace("{slug}", slug).replace("{base}", base);
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <IconButton
      icon={done ? Check : Copy}
      label={`Copy ${label}`}
      size="sm"
      variant="outline"
      onClick={() => {
        void navigator.clipboard?.writeText(text).catch(() => undefined);
        setDone(true);
        window.setTimeout(() => setDone(false), 1500);
      }}
    />
  );
}

function DnsDrawer({ domain, onClose, onVerify }: { domain: CustomDomain | null; onClose: () => void; onVerify?: (d: CustomDomain) => void }) {
  const records = domain ? dnsRecords(domain) : [];
  const footer =
    domain && onVerify && domain.status !== "verified" ? (
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Later
        </Button>
        <Button onClick={() => onVerify(domain)}>
          <RefreshCw aria-hidden />
          Verify now
        </Button>
      </div>
    ) : undefined;
  return (
    <Drawer open={!!domain} onOpenChange={(open) => !open && onClose()} title="DNS records to add" description={domain ? `Ask whoever manages ${domain.domain.split(".").slice(1).join(".")} to add these, then press Verify.` : undefined} footer={footer}>
      <div className="space-y-3 p-5">
        {records.map((r) => (
          <Card key={r.type} className="space-y-2 p-4">
            <StatusChip tone="info">{r.type}</StatusChip>
            <div className="grid gap-2 text-sm sm:grid-cols-[5rem_minmax(0,1fr)_auto] sm:items-center">
              <span className="text-fg-muted">Name</span>
              <code className="truncate rounded-control bg-surface-muted px-2 py-1 font-mono text-xs">{r.name}</code>
              <CopyButton text={r.name} label={`${r.type} name`} />
              <span className="text-fg-muted">Value</span>
              <code className="truncate rounded-control bg-surface-muted px-2 py-1 font-mono text-xs">{r.value}</code>
              <CopyButton text={r.value} label={`${r.type} value`} />
            </div>
          </Card>
        ))}
        <p className="text-xs text-fg-muted">DNS changes can take up to an hour to be seen. The certificate (SSL) is issued by itself once the domain is verified.</p>
      </div>
    </Drawer>
  );
}

function CustomDomains() {
  const { domains } = usePlatformSettingsState();
  const canEdit = useCanEditPlatformSection("domains");
  const schools = platformState().schools.filter((s) => s.status !== "archived");
  const [schoolId, setSchoolId] = useState(schools[0]?.id ?? "");
  const [domain, setDomain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [dns, setDns] = useState<CustomDomain | null>(null);
  const [removing, setRemoving] = useState<CustomDomain | null>(null);
  const nameOf = (id: string) => schools.find((s) => s.id === id)?.name ?? id;

  const add = () => {
    try {
      const added = addDomain(schoolId, domain);
      setDomain("");
      setError(null);
      setDns(added);
      toast.success(`${added.domain} added. Add the DNS records, then verify.`);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const verify = (d: CustomDomain) => {
    try {
      const next = verifyDomain(d.id);
      if (next.status === "verified") {
        toast.success(`${d.domain} is verified. SSL is active.`);
        setDns(null);
      } else toast.error(next.problem ?? "The check failed.");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const columns: DataTableColumn<CustomDomain>[] = [
    { key: "school", header: "School", render: (d) => <span className="font-medium text-fg">{nameOf(d.schoolId)}</span>, sortValue: (d) => nameOf(d.schoolId), card: "title" },
    { key: "domain", header: "Domain", render: (d) => <span className="font-mono text-xs">{d.domain}</span>, sortValue: (d) => d.domain },
    { key: "status", header: "Status", render: (d) => <StatusChip tone={STATUS[d.status][0]} dot>{STATUS[d.status][1]}</StatusChip>, sortValue: (d) => d.status },
    { key: "ssl", header: "SSL", render: (d) => <StatusChip tone={SSL[d.ssl][0]}>{SSL[d.ssl][1]}</StatusChip>, showFrom: 640 },
    { key: "checked", header: "Last check", render: (d) => <span className="text-xs text-fg-muted">{d.checkedAt ? timeAgo(d.checkedAt) : "Not yet"}</span>, showFrom: 760 },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      render: (d) => (
        <div className="flex justify-end gap-1.5">
          <Button size="xs" variant="outline" onClick={() => setDns(d)}>
            DNS records
          </Button>
          {canEdit && d.status !== "verified" && (
            <Button size="xs" variant="soft" onClick={() => verify(d)}>
              <RefreshCw aria-hidden />
              Verify
            </Button>
          )}
          {canEdit && <IconButton icon={Trash2} label={`Remove ${d.domain}`} size="sm" variant="ghost" onClick={() => setRemoving(d)} />}
        </div>
      ),
    },
  ];

  return (
    <Card title="Custom domains" icon={Link2} subtitle="A school's own address, such as portal.sunrise.edu.np." className="p-card" wrapHeader>
      <div className="space-y-4">
        {canEdit && (
          <div className="grid gap-3 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto] md:items-end">
            <FormField label="School">
              <PremiumSelect aria-label="School" value={schoolId} onChange={setSchoolId} options={schools.map((s) => ({ value: s.id, label: s.name }))} className="w-full" />
            </FormField>
            <FormField label="Domain" error={error ?? undefined}>
              <Input value={domain} onChange={(e) => setDomain(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="portal.school.edu.np" className="font-mono" />
            </FormField>
            <Button onClick={add} disabled={!domain.trim()}>
              <Plus aria-hidden />
              Add domain
            </Button>
          </div>
        )}
        <DataTable caption="Custom domains" columns={columns} rows={domains} rowKey={(d) => d.id} cardsOnPhone empty={{ title: "No custom domains", description: "Schools use their address on the platform's domain until one is added." }} />
      </div>
      <DnsDrawer domain={dns} onClose={() => setDns(null)} onVerify={canEdit ? verify : undefined} />
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => !open && setRemoving(null)}
        variant="danger"
        icon={Trash2}
        title={`Remove ${removing?.domain}?`}
        description={`${removing ? nameOf(removing.schoolId) : ""} goes back to its address on the platform's domain. Links to the custom domain stop working.`}
        confirmLabel="Remove domain"
        onConfirm={() => {
          if (removing) removeDomain(removing.id);
          toast.success("Domain removed.");
          setRemoving(null);
        }}
      />
    </Card>
  );
}

export function DomainsSection() {
  const base = usePlatformField("domains.base").value as string;
  const consoleName = usePlatformField("domains.console").value as string;
  const pattern = usePlatformField("domains.pattern").value as string;
  return (
    <>
      <PlatformSectionHeading section="domains" />
      <Callout tone="info" icon={Info}>
        Real DNS and SSL certificates are handled by the server. Here the checks are simulated: a domain containing “fail” fails, the others pass.
      </Callout>
      <SettingsCard title="Addresses" icon={Globe2} subtitle={`Console: ${consoleName}.${base} · A school: ${schoolUrl(pattern, base, "sunrise")}`}>
        <PlatformField field="domains.base" mono />
        <PlatformField field="domains.console" mono suffix={`.${base}`} />
        <PlatformField field="domains.pattern" stacked options={[{ value: "{slug}.{base}", label: `sunrise.${base}` }, { value: "{base}/{slug}", label: `${base}/sunrise` }]} />
        <PlatformField field="domains.reserved" mono placeholder="Type a name and press Enter" />
        <PlatformField field="domains.wwwRedirect" help={`www.${base} opens ${base}.`} />
      </SettingsCard>
      <CustomDomains />
    </>
  );
}
