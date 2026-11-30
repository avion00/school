/** What differs between two versions of a record, field by field, in words. */
import type { AuditFieldChange } from "@/types/access";

const words = (value: unknown): string | null => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.length ? [...value].map(String).sort().join(", ") : null;
  if (typeof value === "object") return null;
  return String(value);
};

export function fieldChanges<T extends object>(before: T, after: T, labels: Partial<Record<keyof T & string, string>>): AuditFieldChange[] {
  return (Object.entries(labels) as [keyof T & string, string][]).flatMap(([field, label]) => {
    const was = words(before[field]);
    const is = words(after[field]);
    return was === is ? [] : [{ field, label, before: was, after: is }];
  });
}
