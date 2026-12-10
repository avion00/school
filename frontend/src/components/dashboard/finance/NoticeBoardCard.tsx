import { Megaphone, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { NOTICE_CATEGORY } from "@/components/dashboard/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ListItem, ListSkeleton } from "@/components/ui/ListItem";
import { StatusChip } from "@/components/ui/StatusChip";
import { useNotices } from "@/hooks/dashboard/useDashboard";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Latest published notices with their audience. */
export function NoticeBoardCard() {
  const navigate = useNavigate();
  const query = useNotices();
  return (
    <Card
      title="Notice Board"
      icon={Megaphone}
      className="h-full"
      actions={
        <Button permission="communication.create" variant="outline-primary" size="sm" shape="pill" onClick={() => navigate("/notices/new")}>
          <Plus aria-hidden />
          New Notice
        </Button>
      }
    >
      <AsyncContent query={query} compact skeleton={<ListSkeleton rows={3} />} empty={{ title: "No notices published", icon: Megaphone }}>
        {(rows) => (
          <div>
            {rows.map((n) => (
              <ListItem
                key={n.id}
                divided
                className="py-2.5"
                onClick={() => navigate("/notices")}
                leading={<span aria-hidden className={cn("ml-1 h-2.5 w-2.5 shrink-0 rounded-pill", NOTICE_CATEGORY[n.category])} />}
                title={n.title}
                trailing={
                  <>
                    <StatusChip tone="brand" className="max-w-40 truncate">{n.audience}</StatusChip>
                    <span className="hidden whitespace-nowrap text-right text-xs text-fg-muted sm:inline">{timeAgo(n.publishedAt, { short: true })}</span>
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
