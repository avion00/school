import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FileSpreadsheet, School, UserPlus, Users } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { BatchSuccess } from "@/components/users/add/BatchSuccess";
import { FromRecords } from "@/components/users/add/FromRecords";
import { ImportUsers } from "@/components/users/add/ImportUsers";
import { OneUser } from "@/components/users/add/OneUser";
import { useUrlState } from "@/hooks/useUrlState";
import { panelSwap } from "@/lib/motion";
import type { ProvisioningBatch } from "@/types/access";

const TABS = [
  { value: "one" as const, label: "One User", icon: UserPlus },
  { value: "records" as const, label: "From School Records", icon: School },
  { value: "import" as const, label: "Import File", icon: FileSpreadsheet },
];
type Tab = (typeof TABS)[number]["value"];

/** Users & Access › Add Users (?tab=one|records|import). */
export function AddUsersPage() {
  const navigate = useNavigate();
  const [url, setUrl] = useUrlState({ tab: "records" });
  const tab = (TABS.some((t) => t.value === url.tab) ? url.tab : "records") as Tab;
  const [batch, setBatch] = useState<ProvisioningBatch | null>(null);
  const [busy, setBusy] = useState(false);
  const formId = `add-users-${tab}`;
  const props = { formId, onCreated: setBatch, onState: setBusy };

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Users & Access", to: "/users" }, { label: "Add Users" }]}
        title="Add Users"
        description="Create one account, or create many at once from your school records."
        actions={
          <>
            <Button variant="outline" size="lg" shape="pill" onClick={() => navigate("/users")}>
              {batch ? "Done" : "Cancel"}
            </Button>
            {!batch && (
              // Submits whichever tab is open (their forms share this id pattern).
              <Button size="lg" shape="pill" type="submit" form={formId} loading={busy}>
                <Users aria-hidden />
                Create Accounts
              </Button>
            )}
          </>
        }
      />

      {batch ? (
        <BatchSuccess batch={batch} onAgain={() => setBatch(null)} />
      ) : (
        <>
          <div className="scrollbar-none max-w-full overflow-x-auto pb-1">
            <SegmentedControl ariaLabel="How to add accounts" variant="pills" size="lg" value={tab} onChange={(v) => setUrl({ tab: v })} options={TABS} />
          </div>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={tab} variants={panelSwap} initial="hidden" animate="show" exit="exit">
              {tab === "one" && <OneUser {...props} />}
              {tab === "records" && <FromRecords {...props} />}
              {tab === "import" && <ImportUsers {...props} />}
            </motion.div>
          </AnimatePresence>
        </>
      )}
    </div>
  );
}
