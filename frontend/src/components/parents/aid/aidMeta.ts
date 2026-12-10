import type { AidStatus, AidType, IncomeBand } from "@/types/parents";

export const AID_STATUS: Record<AidStatus, { label: string; tone: "neutral" | "info" | "warning" | "success" | "danger" | "brand" }> = {
  draft: { label: "Draft", tone: "neutral" },
  submitted: { label: "Submitted", tone: "info" },
  "under-review": { label: "Under review", tone: "brand" },
  "needs-info": { label: "Needs info", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  "partially-approved": { label: "Partly approved", tone: "success" },
  rejected: { label: "Not approved", tone: "danger" },
};

export const AID_TYPE: Record<AidType, string> = { "need-based": "Need-based", merit: "Merit", sibling: "Sibling", staff: "Staff child", "special-case": "Special case" };
export const INCOME_BAND: Record<IncomeBand, string> = { "below-25k": "Below Rs 25,000 a month", "25k-50k": "Rs 25,000–50,000 a month", "50k-100k": "Rs 50,000–1,00,000 a month", "above-100k": "Above Rs 1,00,000 a month" };
export const ROLE_NAME: Record<string, string> = { principal: "Principal", accountant: "Accountant", "school-admin": "School Admin" };
