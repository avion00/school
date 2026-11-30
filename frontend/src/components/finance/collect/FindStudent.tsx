import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Circle, Search, Users } from "lucide-react";

import { PersonAvatar } from "@/components/ui/avatar";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ListSkeleton } from "@/components/ui/ListItem";
import { StatusChip } from "@/components/ui/StatusChip";
import { useRecentStudents, useStudentSearch } from "@/hooks/finance/useFinance";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Step 1 of the counter: search by name, roll, admission no. or parent phone. */
export function FindStudentCard({ selected, onSelect, autoFocus = true }: { selected: string; onSelect: (id: string) => void; autoFocus?: boolean }) {
  const [text, setText] = useState("");
  const query = useDebouncedValue(text, 200);
  const results = useStudentSearch(query, 5);
  const recent = useRecentStudents();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) input.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  return (
    <Card title="Find Student" icon={Users} className="h-full">
      <form
        role="search"
        className="relative"
        onSubmit={(e) => {
          e.preventDefault();
          // Enter picks the first match.
          const first = results.data?.[0];
          if (first && !results.isPlaceholderData) onSelect(first.student.id);
        }}
      >
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" aria-hidden />
        <Input ref={input} type="search" inputSize="lg" value={text} onChange={(e) => setText(e.target.value)} aria-label="Find a student by name, roll, admission number or parent phone" placeholder="Name, roll, admission no. or parent phone" className="rounded-pill pl-9" />
      </form>
      <div className="mt-3 min-h-[19rem]">
        <p className="sr-only" aria-live="polite">
          {results.data && query ? `${results.data.length} students found` : ""}
        </p>
        <AsyncContent query={results} skeleton={<ListSkeleton rows={5} />} empty={{ title: "No student matches", description: "Try a name, admission number or phone.", icon: Search }}>
          {(hits) => (
            <ul className="space-y-1">
              {hits.map(({ student, due, overdue }) => {
                const on = student.id === selected;
                return (
                  <li key={student.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => onSelect(student.id)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-tile border px-2 py-2 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                        on ? "border-primary/30 bg-primary-soft" : "border-transparent hover:bg-surface-muted",
                      )}
                    >
                      <PersonAvatar name={student.name} src={student.photoUrl ?? undefined} size="md" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-fg">{student.name}</span>
                        <span className="block truncate text-xs text-fg-muted">
                          Class {student.label} · Roll {student.roll}
                        </span>
                        <StatusChip tone={due ? (overdue ? "fin-overdue" : "fin-due") : "fin-paid"} className="mt-1">
                          {due ? `${formatMoney(due)} ${overdue ? "Overdue" : "Due"}` : "No Due"}
                        </StatusChip>
                      </span>
                      {on ? <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" aria-hidden /> : <Circle className="h-5 w-5 shrink-0 text-fg-muted/50" aria-hidden />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </AsyncContent>
      </div>
      {recent.data && recent.data.length > 0 && (
        <div className="mt-3 border-t border-border pt-3">
          <h4 className="text-sm font-semibold text-fg">Recent Students</h4>
          <ul className="mt-2 flex flex-wrap gap-3">
            {recent.data.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => onSelect(s.id)} aria-label={`${s.name}, ${s.label}`} title={`${s.name} · ${s.label}`} className="rounded-pill transition-transform duration-fast hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                  <PersonAvatar name={s.name} src={s.photoUrl ?? undefined} size="md" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
