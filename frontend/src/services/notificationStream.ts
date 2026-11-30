/** Development only: something new now and then, for whoever is signed in. */
import { currentSchoolId } from "@/lib/tenancy/context";
import { idTag } from "@/lib/tenancy/ids";
import { isSchoolRunning } from "@/services/platform/running";
import { tenantState } from "@/lib/tenancy/tenantStore";
import { seedProfile } from "@/mocks/schools";
import type { NotificationType } from "@/lib/notifications/rules";
import type { NotificationData } from "@/lib/notifications/types";
import { formatMoney } from "@/lib/format";
import { accessNow, currentSubject } from "@/services/accessSession";
import { notificationService } from "@/services/notificationService";

const DESIGN_PEOPLE = ["Sunita Karki", "Bimal Thapa", "Rekha Shrestha", "Dipak Rai", "Anju Gurung"];
const people = () => {
  const p = seedProfile();
  return p.pinned ? DESIGN_PEOPLE : DESIGN_PEOPLE.map((_, i) => `${p.motherNames[i % p.motherNames.length]} ${p.surnames[i % p.surnames.length]}`);
};
let turn = 0;
tenantState("notification-stream", { init: () => 0, save: () => turn, load: (s) => (turn = s) });

export function simulateOne() {
  if (!isSchoolRunning()) return;
  const me = currentSubject();
  const list = people();
  const person = list[turn % list.length];
  const id = `sim-${idTag(currentSchoolId())}${++turn}`;
  const events: [NotificationType, NotificationData][] = [
    ["message-received", { person: `${person} (parent)`, preview: "Could you share this week's homework?" }],
    ["report-ready", { title: "Daily Attendance Summary", detail: "Ready to download" }],
    ["notice-published", { title: "Library hours extended", audience: "All staff" }],
    ["payment-received", { amount: formatMoney(((turn % 6) + 2) * 50000), person, number: `RCP-2082-0049${String(turn).padStart(2, "0")}`, method: "eSewa", date: accessNow().slice(0, 10) }],
  ];
  // Only kinds this person would receive are created; the rest reach nobody.
  const [type, data] = events[(turn - 1) % events.length];
  return notificationService.emit(type, { id, auto: "Simulated event", to: { userIds: [me.id] }, data, at: notificationService.now() });
}
