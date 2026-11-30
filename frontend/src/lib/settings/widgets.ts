/**
 * The Dashboard's widgets and how a role's choice (show, hide, order) is
 * applied. No saved choice = the designed layout, untouched.
 */
import type { WidgetPref } from "@/types/settings";

export type DashboardTab = "overview" | "academics" | "finance";

export interface WidgetInfo {
  id: string;
  label: string;
  tab: DashboardTab;
}

const w = (tab: DashboardTab, id: string, label: string): WidgetInfo => ({ tab, id, label });

export const DASHBOARD_WIDGETS: WidgetInfo[] = [
  w("overview", "stats", "Headline figures"),
  w("overview", "attendance", "Weekly attendance"),
  w("overview", "today", "Today's highlight"),
  w("overview", "events", "Upcoming events"),
  w("overview", "teachers", "Teachers today"),
  w("overview", "fees", "Fee collection"),
  w("overview", "exams", "Exam countdown"),
  w("academics", "performance", "Performance overview"),
  w("academics", "fee-income", "Fee income"),
  w("academics", "recent-admissions", "Recent admissions"),
  w("academics", "class-performance", "Class performance"),
  w("academics", "admission-progress", "Admission progress"),
  w("academics", "exam-schedule", "Exam schedule"),
  w("finance", "approvals", "Pending approvals"),
  w("finance", "defaulters", "Fee defaulters"),
  w("finance", "collection", "Collection"),
  w("finance", "payments", "Recent payments"),
  w("finance", "performers", "Top performers"),
  w("finance", "activity", "Recent activity"),
  w("finance", "notices", "Notice board"),
  w("finance", "quick-actions", "Quick actions"),
];

/** The saved choice completed with every widget (new ones show, at the end). */
export function completeWidgets(saved: WidgetPref[]): WidgetPref[] {
  const known = new Set(DASHBOARD_WIDGETS.map((x) => x.id));
  const kept = saved.filter((p) => known.has(p.id));
  const listed = new Set(kept.map((p) => p.id));
  return [...kept, ...DASHBOARD_WIDGETS.filter((x) => !listed.has(x.id)).map((x) => ({ id: x.id, visible: true }))];
}

/** The ids to show, in the chosen order, out of those a tab offers. */
export function arrangeWidgets(saved: WidgetPref[], offered: string[]): string[] {
  if (!saved.length) return offered;
  return completeWidgets(saved)
    .filter((p) => p.visible && offered.includes(p.id))
    .map((p) => p.id);
}

/** Moves a widget one place up or down among those of its tab. */
export function moveWidget(saved: WidgetPref[], id: string, by: -1 | 1): WidgetPref[] {
  const list = completeWidgets(saved);
  const tab = DASHBOARD_WIDGETS.find((x) => x.id === id)?.tab;
  const peers = list.filter((p) => DASHBOARD_WIDGETS.find((x) => x.id === p.id)?.tab === tab).map((p) => p.id);
  const other = peers[peers.indexOf(id) + by];
  if (!other) return list;
  const next = [...list];
  const a = next.findIndex((p) => p.id === id);
  const b = next.findIndex((p) => p.id === other);
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}
