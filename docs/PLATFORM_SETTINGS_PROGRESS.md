# Platform Settings — progress

Frontend only, mock data. Part A: engine + Product and Security & Access sections (done). Part B: Communication & AI, Operations and System sections (done).

## Part A

| Step | What | Status | Notes |
|---|---|---|---|
| 1 | Engine: scopes, enforcement, impact, change management | Done | `src/lib/settings/platform/` (schema, enforce, impact, changes) + 20 tests |
| 2 | Home, layout, routes, permissions, Review Changes | Done | `/platform/settings` (home), `/platform/settings/:section`; `components/platform/settings/` (shell, field, review drawer, previews) |
| 3 | Sections: General & Branding, Domains, Defaults, Languages, Security, Sign-in, Team | Done | `routes/platform/settings/sections/`; Change History built now (Part B section) |
| 4 | Wiring: login, console header, emails, favicon, new schools, auth, command palette | Done | `useProduct`, `useBrowserTab`, AuthShell, CreateSchool, authService, SecurityRulesCard, PlatformSearch |
| 5 | Motion, verification, docs | Done | Browser flows below; COMPONENTS.md "Platform Settings" |

### Decisions

- **One registry for platform settings** (`lib/settings/platform/schema.ts`), separate from the school registry. Each key has a `scope` (`platform-only`, `school-default`, `school-enforced`, `per-plan`, `per-school`). Enforced keys have an `enforce` kind: `min` (schools may go higher), `max` (lower), `on` (can't turn off while the platform requires it), `lock` (can't change).
- **School defaults reuse the school registry.** A default for new schools is the school setting itself (`defaults.regional.calendar` → `regional.calendar`), so labels, options and checks can't drift.
- **Enforcement reaches schools in two places.** School *security rules* (Users → Security) are enforced in the access session: `getSession().rules` is the school's own rules with the platform's applied, and `ownRules` keeps what the school chose. Auth reads the same rules, so sign-in, lockout and passwords follow the platform. School *settings* gain an `enforced` layer in the resolver (source `"enforced"`, badge "Set by platform (min 10)" with a lock). Part A has no enforced settings keys yet; Part B uses this for AI, limits and maintenance.
- **Schools may be stricter, not weaker.** Saving a weaker school rule is refused with the platform's note.
- **Change management.** Edits are drafts across sections. Review Changes lists all drafts with before → after and impact, then "Apply now", "Schedule" (a date and time) or "Discard". Scheduled changes count from their time when values are read (`valuesAt`), and are marked applied by a 15-second tick (and at once after dev time travel). Rollback creates a new change restoring the old value; a scheduled change is simply cancelled. Secrets can't be rolled back.
- **Who is told.** Changes that change existing schools (a stricter enforced rule, or a default pushed to existing schools) notify those schools' School Admins in-app and by email (notification `platform-setting-changed`).
- **Older fields stay in step.** `platformStore.settings.productName`, `logo`, `baseDomain`, `platformSubdomain` and the templates new schools copy (`templates.settings`, `templates.securityRules`) are written from the new store, so existing code keeps working.
- **Company details for Billing** (name, address, PAN) live here; Billing's settings (Part 3) will read them from this store rather than keep a copy.
- **Impact counts the real schools** (the tenants in the platform store). Billing-only demo schools have no settings of their own.
- **Platform clock.** Scheduled changes use real time plus a dev day offset (dev panel → Platform date), since the school clock only moves within a day.
- **Permissions.** `platform.settings.view`: Super Admin, Developer, Support. `platform.settings.edit`: Super Admin. New `platform.settings.integrations`: Developer, for Integrations & API and Feature Flags only. Sensitive keys ask for the 2-step code when applied.

- **Login preview is a small replica**, not the real sign-in page: the real `AuthShell` takes over the page theme, so it can't be embedded. It reads the same values.
- **Roles matrix is read-only.** Platform roles are fixed in this version; the school `PermissionMatrix` edits school roles only, so the matrix here is a plain table.
- **Translations (`t()`) start with the sign-in page and shared labels** (~40 strings in `lib/i18n/strings.ts`). More screens adopt `t()` over time; the editor lists whatever is registered.
- **Defaults kept permissive.** Sign-in identifiers, OTP expiry (5 min) and attempts (3) default to what the app already did, so nothing changes until the platform tightens them.
- **Impact is worked out after render** (`useAfterRender`), because reading another school's values switches tenant, which must not happen while React renders.
- **Scheduled changes stay reachable.** With nothing to review, the header button becomes "Scheduled (n)" and opens the same drawer.

### Verification (Step 5)

Browser (Playwright, mock data), all passed, no console errors:

1. Product name → "Vidya": console header, tab title, login page, email and login previews update.
2. Shortest password 8 → 10: impact lists "Sunrise Academy uses 8-character passwords — will be raised to 10 characters"; needs the 2-step code; Sunrise → Users → Security → Passwords shows the locked row "Set by platform (min 10)"; auth and `saveRules` refuse weaker values.
3. Rollback from Change History restores 8 characters as a new change.
4. Schedule a change for tomorrow → shown under "Scheduled" in Review; dev time travel +2 days → in force and marked applied.
5. Custom domain → DNS records drawer → "Verify now" → verified, SSL active.
6. Translation edits show wherever `t()` is used (unit-checked).
7. Removing the last Super Admin is blocked (warning + Save disabled; service refuses too).

Checks: `tsc` clean, `eslint --max-warnings 0` clean, `src/lib/settings` tests pass (47, 20 new). Full suite: 561 passed; one tenancy isolation test timed out under load (15 s) and passes alone.

### Blockers / open items

- None. Note for development: the Vite watcher on this machine sometimes misses edits (a stale module was served once); touching the file fixes it.

## Part B

| Step | What | Status | Notes |
|---|---|---|---|
| 1 | Communication: Email, SMS, Push | Done | Sections + `ChannelBits` (test send → outbox, EN/NE template editor, SMS counter). Sender ID requests: schools ask from Settings › Messaging; approving sets the school's `messaging.smsSenderId` and tells its admins. Cost per SMS is stored on each send (`costPaisa`); Campaigns shows price and this month's spend. |
| 2 | AI | Done | Kill switch with preview, provider placeholders, features table (on, plans, monthly limit, sample usage), privacy, usage dashboard. `isAIEnabled(feature)`: global → plan → school → feature; `aiService` refuses calls when off; ✨ UI hides or shows "AI features are temporarily unavailable". Schools get an AI switch (System) when the platform allows it. |
| 3 | Feature Flags | Done | Table, Flag drawer (kind, who, percent, beta, start/end, notes, live "Will turn on for n schools"), archive, beta programme. Mock flags `new-report-builder`, `parent-app-meetings`, `face-attendance` gate UI; `sms-gateway-off` is a kill switch for SMS. `useFeature` checks platform flags first. |
| 4 | Limits & Quotas | Done | Upload sizes and types (FileDropzone), storage warn/full, rate limits (shown), exports, SMS daily cap and recipients per send (enforced when a message is sent), plan limits link to Billing. |
| 5 | Data, Privacy & Backups | Done | Backup schedule, per-school last backup, "Back up all now" (the school JSON copy; failures notify the platform), restore rules, retention minimums (audit ≥ 1 y, finance ≥ 5 y), privacy requests (approve / reject / mark done), notices, hosting text (also on `/legal`). |
| 6 | Maintenance & Announcements | Done | Window for all or chosen schools, from/until, roles that can still work, banner preview; applied via Review Changes; School Admins are notified and see "Maintenance is planned" until it starts. Announcements (audience, roles, dates, dismissible, views), release notes → "What's new", system status. |
| 7 | Integrations & API | Done | API keys (scopes, expiry, shown once, revoke with 2-step), webhooks (events, test event, delivery log), connected services, maps key and calendar sync. |
| 8 | Legal & Policies | Done | 5 documents, draft editor, publish with summary and "must accept", version history, acceptance tracking. School Admins get a blocking accept dialog. Public `/legal/:doc`; Terms · Privacy links on sign-in. |
| 9 | Change History & Danger Zone | Done | History gains a scope column and a before/after drawer (secrets stay masked). Danger Zone: pause all schools (read-only), sign everyone out, rotate secrets (mock), reset translations, erase closed schools past retention; each needs the 2-step code and a typed word, and is audited. |
| 10 | Search, help, notifications, checks, docs | Done | Command palette already indexes every registry key; "How it works" popover per section; platform notifications for sender ID requests, backup failures, legal publish and full acceptance. |

### Decisions

- **Lists apply at once; values go through Review Changes.** Registry keys (AI switch, prices, limits, maintenance window…) are drafts with impact, schedule and rollback. Lists (flags, templates, keys, webhooks, announcements, legal versions, privacy requests) are edited directly in `platformOpsStore`; every action is audited.
- **School code reads the platform only through small services** (`platformSetting`, `isAIEnabled`, `platformFlagAllows`, `useUploadLimits`, `useMaintenance`), so school modules don't depend on platform UI stores.
- **Stable rollouts.** A percent flag puts a school in when `FNV-1a(flagKey:schoolId) % 100 < percent`, so raising the percent only adds schools. Beta schools get release flags as soon as they're on for anyone. A kill switch inverts: on = feature off.
- **Maintenance times are local** ("YYYY-MM-DDTHH:mm", from the date pickers) and are compared with the platform's local minute, so dev time travel works. Platform maintenance overrides a school's own switch; the platform team is never locked out.
- **Notifications are in memory per school**, so a notice sent from the platform tab isn't seen by a school opened later in another tab. The "Maintenance is planned" bar is therefore read from the saved window, not only from the notification.
- **Prices are per send.** A price change affects new SMS only; earlier sends keep their recorded cost.
- **Secrets are placeholders.** API key secrets are generated once and only the prefix is kept; real secret storage belongs to the backend.

### Verification (Step 10)

Browser (Playwright, mock data), all 10 passed, no console errors:

1. AI switch off → applied with 2-step → Sunrise › Parent meetings shows "AI features are temporarily unavailable"; `isAIEnabled` false.
2. `parent-app-meetings` at 30%: same schools on repeated checks (1 of 4 on); `sms-gateway-off` set to Everyone → "Will turn the feature off for 4 schools" → SMS blocked; set back to Off.
3. Cost per SMS 60 → 59 paisa → Sunrise Campaigns shows "Rs 0.59 per SMS"; test SMS appears in the outbox; approving Himalayan's sender ID sets its SMS sender ID to HIMALAYAN.
4. Largest picture 5 → 1 MB → a 2 MB upload on Settings › My Profile: "signature.png is 2.0 MB. The largest file allowed is 1.0 MB."
5. Maintenance for Sunrise and Himalayan tomorrow → Sunrise's admin sees "Maintenance is planned" → dev time travel +1 day → Sunrise shows "Down for maintenance", Everest doesn't.
6. Privacy Policy v2 published with acceptance → Sunrise School Admin gets the dialog → "I accept" → tracking shows 1 of 7.
7. API key shown once (gone after closing) → Revoke asks for the code → Revoked.
8. Webhook "Send test" → `test.ping` in recent deliveries.
9. Change History: view the AI change's before/after, roll back with the code → AI back on.
10. Support sees every section view-only; a Developer can change Integrations (and Flags) but SMS is view-only.

Checks: `tsc` clean, `eslint . --max-warnings 0` clean, full test suite 572 passed (15 skipped), including 10 new tests for `ops.ts`.

### Blockers / open items

- None blocking. Mock limits: notifications don't persist across page loads (see Decisions); usage figures, system status and delivery reports are sample data; rate limits are shown, not enforced (server work).
