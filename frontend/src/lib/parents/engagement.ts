import type { EngagementBand, EngagementStats } from "@/types/parents";

export const ENGAGEMENT_WEIGHTS = { app: 30, read: 25, meetings: 20, consents: 15, requests: 10 } as const;

export interface EngagementResult {
  score: number;
  band: EngagementBand;
  /** One plain sentence per part of the score. */
  explanation: string[];
}

const ratio = (done: number, total: number) => (total > 0 ? Math.max(0, Math.min(1, done / total)) : null);

/** App use counts fully within a week, half within 30 days, nothing after that. */
function appPart(days: number | null): number {
  if (days === null) return 0;
  if (days <= 7) return 1;
  if (days <= 30) return 0.5;
  return 0;
}

export const bandOf = (score: number): EngagementBand => (score >= 70 ? "high" : score >= 40 ? "medium" : "low");

/**
 * 0–100 engagement for one guardian. Parts with nothing to measure (no meetings
 * held, no consent forms sent…) are left out and the rest scaled up, so a
 * parent isn't marked down for what the school never asked.
 */
export function engagementScore(s: EngagementStats): EngagementResult {
  const W = ENGAGEMENT_WEIGHTS;
  const parts: { weight: number; value: number | null; text: string }[] = [
    {
      weight: W.app,
      value: appPart(s.appLastActiveDays),
      text:
        s.appLastActiveDays === null
          ? "Has never opened the parent app."
          : s.appLastActiveDays <= 7
            ? "Used the parent app this week."
            : s.appLastActiveDays <= 30
              ? "Used the parent app this month."
              : "Hasn't opened the parent app in over a month.",
    },
    { weight: W.read, value: s.readRate, text: `Reads ${Math.round(s.readRate * 100)}% of school messages.` },
    {
      weight: W.meetings,
      value: ratio(s.meetingsAttended, s.meetingsInvited),
      text: s.meetingsInvited ? `Came to ${s.meetingsAttended} of ${s.meetingsInvited} meetings.` : "No meetings to attend yet.",
    },
    {
      weight: W.consents,
      value: ratio(s.consentsAnswered, s.consentsSent),
      text: s.consentsSent ? `Answered ${s.consentsAnswered} of ${s.consentsSent} consent forms.` : "No consent forms sent yet.",
    },
    {
      weight: W.requests,
      value: ratio(s.requestsOnTime, s.requestsTotal),
      text: s.requestsTotal ? `Replied on time to ${s.requestsOnTime} of ${s.requestsTotal} requests.` : "No requests to reply to.",
    },
  ];
  const counted = parts.filter((p) => p.value !== null);
  const weight = counted.reduce((n, p) => n + p.weight, 0);
  const score = weight ? Math.round((counted.reduce((n, p) => n + p.weight * (p.value as number), 0) / weight) * 100) : 0;
  return { score, band: bandOf(score), explanation: parts.map((p) => p.text) };
}

/** What the score means, for the ⓘ next to engagement charts. */
export const ENGAGEMENT_HELP =
  "Engagement (0–100) combines parent app use in the last 30 days, the share of school messages read, meeting attendance, consent forms answered and replies to school requests. Parts the school hasn't used yet are left out.";
