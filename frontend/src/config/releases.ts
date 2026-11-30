/** The app's version and what each release brought (Settings › System and the help panel). */
export interface Release {
  id: string;
  date: string;
  title: string;
  detail: string;
}

export const RELEASES: Release[] = [
  { id: "1.1.0", date: "2025-11-26", title: "Notifications, logs and help", detail: "A notification centre, activity and audit logs, search from anywhere, help for each page and clearer error screens." },
  { id: "1.0.0", date: "2025-11-20", title: "Settings", detail: "One place for the school profile, formats, theme, roles, integrations, backups and history." },
  { id: "0.9.0", date: "2025-11-12", title: "Users & Access", detail: "Roles, data scopes, sign-in rules and the activity log." },
  { id: "0.8.0", date: "2025-10-28", title: "Reports & Analytics", detail: "A report library, builder, certificates and schedules." },
];

export const APP_VERSION = RELEASES[0].id;
