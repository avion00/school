import { Plus, UserX, Users } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { TEACHER_STATUS } from "@/components/dashboard/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ListItem, ListSkeleton } from "@/components/ui/ListItem";
import { StatusChip } from "@/components/ui/StatusChip";
import { useTeachersToday } from "@/hooks/dashboard/useDashboard";

/** Who's teaching today and their attendance status. */
export function TeachersTodayCard() {
  const navigate = useNavigate();
  const query = useTeachersToday();
  return (
    <Card
      title="Teachers Today"
      icon={Users}
      className="h-full"
      actions={
        <Button permission="teachers.create" variant="outline-primary" size="sm" shape="pill" onClick={() => navigate("/teachers/new")}>
          <Plus aria-hidden />
          Add Teacher
        </Button>
      }
    >
      <AsyncContent query={query} compact skeleton={<ListSkeleton rows={4} />} empty={{ title: "No teachers scheduled today", icon: UserX }}>
        {(teachers) => (
          <div>
            {teachers.map((t) => {
              const status = TEACHER_STATUS[t.status];
              return (
                <ListItem
                  key={t.id}
                  divided
                  metaClassName="flex-[1.6]"
                  leading={<PersonAvatar name={t.name} src={t.avatarUrl} size="md" />}
                  title={t.name}
                  subtitle={
                    <span className="md:hidden">
                      {t.className} • {t.subject}
                    </span>
                  }
                  meta={
                    <>
                      <span className="text-fg-muted">Teaching </span>
                      <span className="text-fg">
                        {t.className} • {t.subject}
                      </span>
                    </>
                  }
                  trailing={<StatusChip tone={status.tone}>{status.label}</StatusChip>}
                />
              );
            })}
          </div>
        )}
      </AsyncContent>
    </Card>
  );
}
