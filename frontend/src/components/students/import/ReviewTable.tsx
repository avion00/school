import { useState } from "react";
import { Table2, Trash2 } from "lucide-react";

import { BulkActionBar } from "@/components/ui/BulkActionBar";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import type { ImportField } from "@/types/student";

type Filter = "all" | "valid" | "errors";

const EDITABLE: { field: ImportField; header: string }[] = [
  { field: "name", header: "Name" },
  { field: "gender", header: "Gender" },
  { field: "dateOfBirth", header: "DOB" },
  { field: "className", header: "Class" },
  { field: "guardianName", header: "Guardian" },
  { field: "phone", header: "Phone" },
];

/**
 * Review & Validate: every parsed row with its problems. Error rows are
 * tinted, bad cells outlined with the reason in a tooltip; "Fix" turns the
 * row's cells into inputs and each edit revalidates.
 */
export interface ReviewRow<F extends string> {
  rowNo: number;
  values: Record<F, string>;
  errors: { field: F; message: string }[];
}

export function ReviewTable<F extends string = ImportField>({
  rows,
  targetClassName = "",
  onEdit,
  onRemove,
  editable = EDITABLE as unknown as { field: F; header: string }[],
}: {
  rows: ReviewRow<F>[];
  /** Shown in the Class column when the file has no class. */
  targetClassName?: string;
  onEdit: (rowNo: number, field: F, value: string) => void;
  onRemove: (rowNos: number[]) => void;
  /** The columns shown and editable (default: the student fields). */
  editable?: { field: F; header: string }[];
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<number[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const errors = rows.filter((r) => r.errors.length);
  const shown = filter === "all" ? rows : filter === "valid" ? rows.filter((r) => !r.errors.length) : errors;

  const columns: DataTableColumn<ReviewRow<F>>[] = [
    { key: "row", header: "Row #", render: (r) => <span className="tabular text-fg-muted">{r.rowNo}</span>, width: "w-16" },
    ...editable.map(
      (c): DataTableColumn<ReviewRow<F>> => ({
        key: c.field,
        header: c.header,
        render: (r) => ((c.field as string) === "className" && !r.values[c.field] ? <span className="text-fg-muted">{targetClassName || "—"}</span> : r.values[c.field] || ""),
        cellError: (r) => r.errors.find((e) => e.field === c.field)?.message,
        edit: { label: c.header, value: (r) => r.values[c.field], onCommit: (r, v) => onEdit(r.rowNo, c.field, v.trim()) },
      }),
    ),
    {
      key: "status",
      header: "Status",
      render: (r) => (r.errors.length ? <StatusChip tone="danger" dot>Error</StatusChip> : <StatusChip tone="success" dot>Valid</StatusChip>),
    },
  ];

  return (
    <Card title="Review Data" icon={Table2} iconStyle="tile">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            options={[
              { value: "all" as const, label: "All", count: rows.length },
              { value: "valid" as const, label: "Valid", count: rows.length - errors.length },
              { value: "errors" as const, label: "Errors", count: errors.length, tone: "danger" },
            ]}
            value={filter}
            onChange={setFilter}
            variant="pills"
            size="md"
            ariaLabel="Show rows"
          />
          <BulkActionBar
            count={selected.length}
            onClear={() => setSelected([])}
            actions={[
              {
                label: "Remove from import",
                icon: Trash2,
                tone: "danger",
                onClick: () => {
                  onRemove(selected.map(Number));
                  setSelected([]);
                },
              },
            ]}
          />
        </div>
        <DataTable
          caption="Rows to import"
          columns={columns}
          rows={shown}
          rowKey={(r) => r.rowNo}
          rowLabel={(r) => `row ${r.rowNo}`}
          rowTone={(r) => (r.errors.length ? "danger" : undefined)}
          editingRow={(r) => editing.includes(r.rowNo)}
          selection={{ selected, onChange: setSelected }}
          rowActions={(r) => (
            <button
              type="button"
              onClick={() => setEditing((cur) => (cur.includes(r.rowNo) ? cur.filter((x) => x !== r.rowNo) : [...cur, r.rowNo]))}
              className="rounded-sm text-body font-medium text-fg-muted underline underline-offset-2 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
              aria-label={editing.includes(r.rowNo) ? `Finish editing row ${r.rowNo}` : `Fix row ${r.rowNo}`}
            >
              {editing.includes(r.rowNo) ? "Done" : "Fix"}
            </button>
          )}
          pageSize={10}
          minWidth="min-w-[60rem]"
          empty={{ title: filter === "errors" ? "No errors. Every row is valid." : "No rows" }}
        />
      </div>
    </Card>
  );
}
