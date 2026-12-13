/** "How it works" for each Platform Settings section: a few plain steps. */
import type { PlatformSectionId } from "./schema";

export const PLATFORM_HELP: Record<PlatformSectionId, string[]> = {
  general: ["Change the product name, logo and colours; the previews update as you type.", "Press Review Changes to see every change together, then apply now or at a set time.", "Each change is kept in Change History and can be reverted."],
  domains: ["The base domain gives every school its own address.", "Add a custom domain, copy the DNS records to the school's DNS, then press Verify.", "Certificates are issued automatically once DNS is right."],
  defaults: ["These values are copied into each new school.", "Tick “Also change existing schools” to push a value to schools that still use the old default.", "Schools can change defaults afterwards."],
  languages: ["Turn languages on or off; English can't be removed.", "Edit a translated word and it changes everywhere.", "Missing words fall back to English."],
  security: ["Rules marked “Schools can be stricter” are minimums for every school.", "The impact note shows which schools are below a new minimum.", "Console network rules apply to the platform team only."],
  "sign-in": ["Choose how each kind of person signs in.", "Turning a method off signs nobody out; they use another method next time.", "Codes and links are sent through Email and SMS settings."],
  team: ["Invite people and give them a platform role.", "Support can look at schools but not change platform settings.", "Developers can change only Integrations and Feature Flags."],
  email: ["Fill in the mail server, then send a test email; it appears in the outbox.", "Edit a system template in English and Nepali; variables like {{name}} are filled in when sent.", "Turn on custom senders to let schools send from their own address."],
  sms: ["The cost per SMS is what schools pay for each part; new sends use the new price.", "Approve a school's sender ID request and the school uses it straight away.", "Nepali text fits 70 characters per SMS; English fits 160."],
  push: ["Add the app keys, then send a test notification.", "Quiet hours hold notifications until morning, except urgent ones."],
  ai: ["The AI switch turns every ✨ feature off at once for every school.", "Then each feature checks the school's plan, the school's own AI setting and the feature switch.", "Contact details are never sent to AI, and AI only suggests; people decide."],
  flags: ["A flag turns a feature on for everyone, some plans, some schools or a percent of schools.", "Percent rollouts are stable: the same schools stay in as you raise the number.", "A kill switch works the other way: turning it on switches the feature off."],
  limits: ["Upload limits are checked by every upload box, with a clear message when a file is too big.", "SMS and recipient caps stop a send before it goes out.", "Student and user limits come from each plan in Plans & Billing."],
  data: ["Every school is backed up nightly; “Back up all now” makes a fresh copy.", "Retention minimums apply to every school; schools may keep data longer.", "Approve, reject and close privacy requests within 30 days."],
  maintenance: ["Set a window for all or chosen schools, then apply it from Review Changes.", "School Admins are told when it's scheduled; the platform team can always get in.", "Announcements and release notes apply straight away."],
  integrations: ["A new API key is shown once; store it safely.", "Revoking a key asks for your 2-step code and stops it at once.", "Send a test event to check a webhook; deliveries are listed below it."],
  legal: ["Edit the draft, then publish a new version with a one-line summary.", "If acceptance is required, School Admins must accept before they continue.", "Track acceptance below; every version is kept."],
  history: ["Every platform change is listed with before and after; secrets are masked.", "Revert puts the old value back after showing who it affects.", "Sensitive reverts ask for your 2-step code."],
  danger: ["Only Super Admins can use these.", "Each action asks for your 2-step code and a typed word.", "Every action is written to the audit log."],
};
