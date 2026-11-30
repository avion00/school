import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { CredentialPanel } from "@/components/auth/CredentialPanel";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CountUp } from "@/components/ui/CountUp";
import { IconTile } from "@/components/ui/IconTile";
import { StatusChip } from "@/components/ui/StatusChip";
import { ACCOUNT_TYPE } from "@/components/users/meta";
import { useSchoolDocumentProfile } from "@/hooks/useSchoolDocumentProfile";
import { formatCount } from "@/lib/format";
import { fadeUp } from "@/lib/motion";
import { schoolProfileNow } from "@/services/schoolProfileService";
import type { AccountType, ProvisioningBatch } from "@/types/access";

/** After creating: the counts and, this once, the new logins (card, or slips for many). */
export function BatchSuccess({ batch, onAgain }: { batch: ProvisioningBatch; onAgain: () => void }) {
  const navigate = useNavigate();
  const profile = useSchoolDocumentProfile().data ?? schoolProfileNow();
  const types = Object.entries(batch.byType) as [AccountType, number][];
  const credentials = batch.credentials.map((c) => ({
    accountId: c.userId, name: c.name, roleName: c.roleName, detail: c.linkedLabel, username: c.username, password: c.password, mustChangePassword: c.mustChangePassword,
  }));

  return (
    <motion.div variants={fadeUp} initial="hidden" animate="show">
      <Card>
        <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 px-card py-12 text-center" aria-live="polite">
          <IconTile icon={CheckCircle2} tone="success" size="lg" round />
          <h2 className="text-2xl font-semibold text-fg">
            <CountUp value={batch.created} format={formatCount} /> {batch.created === 1 ? "account" : "accounts"} created
          </h2>
          <ul className="flex flex-wrap justify-center gap-2" aria-label="Created by type">
            {types.map(([type, count]) => (
              <li key={type}>
                <StatusChip tone="brand" size="md">
                  <CountUp value={count} format={formatCount} /> {count === 1 ? ACCOUNT_TYPE[type].label : ACCOUNT_TYPE[type].plural}
                </StatusChip>
              </li>
            ))}
            {batch.skipped > 0 && (
              <li>
                <StatusChip tone="warning" size="md">{batch.skipped} rows skipped</StatusChip>
              </li>
            )}
          </ul>
          <p className="text-sm text-fg-muted">
            {batch.smsSent ? `Usernames sent by SMS to ${formatCount(batch.smsSent)}.` : "No login details have been sent yet."} Roles and class access were set automatically; accounts show as “Not activated” until the first sign-in.
          </p>
          <div className="w-full">
            <CredentialPanel credentials={credentials} profile={profile} />
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Button variant="ghost" shape="pill" onClick={onAgain}>
              <Plus aria-hidden /> Add more
            </Button>
            <Button shape="pill" onClick={() => navigate("/users?status=invited")}>
              View new accounts <ArrowRight aria-hidden />
            </Button>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}
