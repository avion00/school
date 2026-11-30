/** The user import file: its fields, how headers map to them, and rows. Pure. */
export type UserImportField = "name" | "type" | "phone" | "email" | "role" | "username";

export const USER_IMPORT_FIELDS: { field: UserImportField; label: string; required?: boolean; aliases: string[] }[] = [
  { field: "name", label: "Full name", required: true, aliases: ["name", "full name", "person"] },
  { field: "type", label: "Account type", required: true, aliases: ["type", "account type", "category"] },
  { field: "phone", label: "Phone", required: true, aliases: ["phone", "mobile", "contact", "phone number"] },
  { field: "email", label: "Email", aliases: ["email", "e-mail", "email address"] },
  { field: "role", label: "Role", aliases: ["role", "access"] },
  { field: "username", label: "Username", aliases: ["username", "user name", "login"] },
];

const norm = (s: string) => s.trim().toLowerCase().replace(/[_-]+/g, " ");

/** Each column's field, matched by its header; a field is used once. */
export function mapUserHeaders(headers: string[]): (UserImportField | null)[] {
  const used = new Set<UserImportField>();
  return headers.map((h) => {
    const match = USER_IMPORT_FIELDS.find((f) => !used.has(f.field) && f.aliases.includes(norm(h)));
    if (!match) return null;
    used.add(match.field);
    return match.field;
  });
}

/** Data rows (after the header line) as named values; blank lines are skipped. */
export function userRows(table: string[][], mapping: (UserImportField | null)[]) {
  return table
    .slice(1)
    .map((cells, i) => {
      const values: Record<UserImportField, string> = { name: "", type: "", phone: "", email: "", role: "", username: "" };
      mapping.forEach((field, c) => {
        if (field) values[field] = (cells[c] ?? "").trim();
      });
      return { rowNo: i + 2, values };
    })
    .filter((r) => Object.values(r.values).some(Boolean));
}

export const USER_IMPORT_TEMPLATE = {
  headers: USER_IMPORT_FIELDS.map((f) => f.label),
  rows: [
    ["Ramila Shahi", "staff", "9841000111", "ramila.shahi@school.edu.np", "Staff", ""],
    ["Deepak Gautam", "teacher", "9841000222", "", "Teacher", "deepak.gautam"],
  ],
};
