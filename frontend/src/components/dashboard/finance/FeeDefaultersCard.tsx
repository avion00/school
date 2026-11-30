import { ArrowRight, Check, PartyPopper, Users } from "lucide-react";

import { AsyncContent } from "@/components/ui/AsyncContent";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ListItem, ListSkeleton } from "@/components/ui/ListItem";
import { useFeeDefaulters, useRemindDefaulters } from "@/hooks/dashboard/useDashboard";
import { formatMoney } from "@/lib/format";

/** Students with overdue fees; send reminders one by one or to everyone. */
export function FeeDefaultersCard() {
  const query = useFeeDefaulters();
  const remind = useRemindDefaulters();
  const pending = (query.data ?? []).filter((d) => !d.reminded).map((d) => d.id);
  return (
    <Card
      title="Fee Defaulters"
      icon={Users}
      iconStyle="tile"
      className="h-full"
      actions={
        <Button permission="fees.create" variant="link" size="sm" className="gap-1.5 px-1" disabled={pending.length === 0 || remind.isPending} onClick={() => remind.mutate(pending)}>
          Remind All
          <ArrowRight aria-hidden />
        </Button>
      }
    >
      <AsyncContent query={query} compact skeleton={<ListSkeleton rows={4} />} empty={{ title: "No overdue fees", icon: PartyPopper }}>
        {(rows) => (
          <div>
            {rows.map((d) => (
              <ListItem
                key={d.id}
                divided
                className="py-1.5"
                leading={<PersonAvatar name={d.name} size="md" />}
                title={d.name}
                subtitle={<span className="md:hidden">{d.className}</span>}
                meta={d.className}
                metaClassName="w-14 flex-none"
                trailing={
                  <>
                    <span className="text-right text-sm font-semibold tabular text-danger">{formatMoney(d.amountDue)}</span>
                    <Button permission="fees.create"
                      variant="outline"
                      size="xs"
                      shape="pill"
                      disabled={d.reminded}
                      aria-label={d.reminded ? `Reminder sent to ${d.name}` : `Send fee reminder to ${d.name}`}
                      onClick={() => remind.mutate([d.id])}
                    >
                      {d.reminded ? (
                        <>
                          <Check aria-hidden />
                          Sent
                        </>
                      ) : (
                        "Remind"
                      )}
                    </Button>
                  </>
                }
              />
            ))}
          </div>
        )}
      </AsyncContent>
    </Card>
  );
}
