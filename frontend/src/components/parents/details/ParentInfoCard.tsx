import { User } from "lucide-react";

import { DetailCard } from "@/components/ui/DetailCard";
import type { Parent } from "@/api/types/parents";
import type { ParentDetailView } from "@/api/types/parents";

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <span className="min-w-[140px] text-[0.78125rem] text-muted-foreground">{label}</span>
      <span className="text-right text-[0.8125rem] font-medium text-foreground">{value || "—"}</span>
    </div>
  );
}

export function ParentInfoCard({ parent, mock }: { parent: Parent; mock: ParentDetailView }) {
  return (
    <DetailCard icon={User} title="Personal & Contact">
      <div className="divide-y divide-border/40">
        <Row label="Full Name"          value={parent.name} />
        <Row label="Gender"             value={parent.gender} />
        <Row label="Relation"           value={parent.relation} />
        <Row label="Occupation"         value={parent.occupation} />
        <Row label="Nationality"        value={mock.nationality} />
        <Row label="Religion"           value={mock.religion} />
        <Row label="Phone"              value={parent.phone} />
        <Row label="Alternate Phone"    value={parent.alternatePhone || "—"} />
        <Row label="Email"              value={parent.email} />
        <Row label="Current Address"    value={parent.address} />
        <Row label="Permanent Address"  value={mock.permanentAddress} />
        <Row label="Emergency Contact"  value={mock.emergencyContact} />
        <Row label="Emergency Relation" value={mock.emergencyRelation} />
      </div>
    </DetailCard>
  );
}
