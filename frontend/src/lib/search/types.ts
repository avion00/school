/** One searchable thing: a person, a record, a page, a setting or an action. Pure data. */
import type { Permission } from "@/lib/access/permissions";
import type { AccessResource } from "@/lib/access/scope";

export const SEARCH_GROUPS = ["actions", "people", "classes", "finance", "exams", "reports", "communication", "settings", "pages"] as const;
export type SearchGroup = (typeof SEARCH_GROUPS)[number];

export const GROUP_LABEL: Record<SearchGroup, string> = {
  actions: "Actions",
  people: "People",
  classes: "Classes",
  finance: "Finance",
  exams: "Exams",
  reports: "Reports",
  communication: "Notices & events",
  settings: "Settings",
  pages: "Pages",
};

export type SearchKind = "student" | "parent" | "teacher" | "staff" | "class" | "subject" | "house" | "receipt" | "invoice" | "exam" | "report" | "notice" | "event" | "setting" | "page" | "action" | "appointment" | "visitor" | "volunteer" | "aid";

export interface SearchDoc {
  id: string;
  group: SearchGroup;
  kind: SearchKind;
  title: string;
  subtitle?: string;
  keywords?: string[];
  route: string;
  /** Who may find it: a permission… */
  permission?: Permission;
  /** …over whole classes or the whole school. */
  level?: "class" | "school";
  /** …and, for a record, whether it is within the person's scope. */
  resource?: AccessResource;
  /** Settings pages and pages follow the route table instead. */
  byRoute?: boolean;
  /** Breaks ties: a few points for the more useful of two equal matches. */
  boost?: number;
}
