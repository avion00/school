# Plans & Billing (Platform Console): progress

Frontend only, mock data. Code in `frontend/src` (see COMPONENTS.md › Plans & Billing).

## Decisions
- Demo "today" is 26 Nov 2025 (`ACCESS_TODAY`); fiscal year 2082/83 = 17 Jul 2025 – 16 Jul 2026. Fiscal months are bucketed 17th → 16th of the English month (approximation of Shrawan–Ashadh).
- Billing plans (`types/billing.ts`) are the source of truth. The tenancy `Plan` in the platform store is a mirror (`toTenancyPlan`), refreshed on every billing write, so module gates and limit warnings keep reading what they always read.
- Demo plans changed to Starter / Standard / Premium / Enterprise (the old "Trial" plan is gone; trials are a subscription status). Everest is a Starter trial. Standard keeps leaving out campaigns and the report builder (existing tests and gates).
- The 4 demo tenants are real schools; 19 more are billing-only customers (`BillingCustomer.tenant = false`) so the platform Schools page and its head-counts stay light. Sync to the school applies only to tenants.
- Tenant usage is live: students and staff from the school's own stores (`headCounts`, moved to `services/platform/headCounts.ts`), SMS from the Communication outbox; storage from the last snapshot.
- Extra students: charged automatically beyond the plan's included students; places bought as the "Extra students" add-on raise the limit and are not charged twice.
- Cancelled subscriptions also suspend the school (no access), like a suspension.
- A plan price change locks each current subscriber's old price until their period ends (`priceLock`); past-due renewals pick up the new price straight away.
- Outstanding includes 13% VAT (Rs 1,42,380 on Rs 1,26,000 of unpaid renewals); ARR/MRR are before VAT. Seed hits ARR Rs 9,79,200 / MRR Rs 81,600 / 17 paying / 3 trials exactly.
- Schools page edits follow into billing: setting the plan by hand moves the subscription (no proration); suspend/reactivate there moves the subscription status.
- New schools start on a trial of the chosen plan (plan's `trialDays`) with a trial subscription.

## Part 1
| Step | Scope | Status | Notes |
|---|---|---|---|
| 1 | `types/billing.ts` | done | Parts 2–3 types included |
| 2 | `lib/billing/` engine + tests | done | pricing, proration, lifecycle, usage, metrics, sync, dates; 25 tests |
| 3 | store, service, mock data, tenancy sync | done | `billingStore`, `billingService`; createSchool wired |
| 4 | routes, sub-nav, permissions | done | One sidebar item; SegmentedControl sub-nav; Parts 2–3 tabs show "Coming next" |
| 5 | Billing Overview | done | KPIs, revenue chart, plan mix, renewals, trials, needs attention, activity; period pill; export |
| 6 | Plans + plan editor + add-ons | done | Pricing cards; editor with live preview; archive instead of delete when subscribed; add-ons drawer |
| 7 | Subscriptions list + detail | done | Status tabs, filters, selection + bulk reminder/export; detail with price breakdown, usage + suggestions, add-ons, history, all actions |

## Part 2
| Step | Scope | Status | Notes |
|---|---|---|---|
| 1 | Engine: invoicing, allocation, numbering + tests | done | 17 tests (totals with discount + VAT, rounding, renewal, proration, words, allocation, numbering across FYs, credit notes, seed checks) |
| 2 | Gateway layer `services/payments/` | done | Mock eSewa, Khalti, Fonepay (QR, 2 min), ConnectIPS; card disabled; dev panel › Payments picks the outcome; `docs/PAYMENTS.md` |
| 3 | Services + automation + mock ledger | done | `billingLedger.ts`; 62 invoices, 56 payments (2 slips to verify, 2 failed, 1 refunded), 1 credit note |
| 4 | Invoices page + detail + New Invoice | done | KPIs, status tabs, filters (school, type, date, plan), search, row menu; A4 TAX INVOICE with pay QR; actions, payments, timeline |
| 5 | Payments page | done | KPIs with online-share ring, gateway tiles, tabs, To-verify split view with slip and match, Record Payment, Refund, Reallocate |
| 6 | School: Settings › Subscription & Billing | done | Plan card, usage rings, invoices (PDF / Pay), pay flow, compare / upgrade now (proration) / request, buy SMS / add students, banner |
| 7 | Wire into Part 1 | done | Subscription detail "Invoices & Payments" card (invoices, payments, statement, New invoice, Record payment); Overview New Invoice and Outstanding link |
| 8 | Motion + verification + docs | done | Step slide in the pay flow, success check, verified row collapses with a tick; all reduced-motion aware |

### Part 2 decisions
- VAT is on taxable lines only. A discount is shared between taxable and non-taxable lines by value, so VAT is on (taxable − its share of the discount).
- Numbers are given when a draft is issued (drafts have none), so deleting a draft never leaves a gap. Fiscal year by Shrawan 1 (`billingFiscalYear`).
- Overdue = an issued invoice with a balance after its due date. Collected = payments received less refunds.
- Renewal invoices are issued 15 days (`renewalLeadDays`) before a period or trial ends and are due on the first day of the new period; trials include the one-time setup line.
- Upgrades by the school are allowed when `schoolCanUpgrade` is on and only to a bigger plan; downgrades go through "Request" (logged as an upgrade request and a platform notification).
- Bank-slip files keep only the file name in the mock; the slip preview is drawn from what the school typed.
- "Download PDF" opens the print dialog on an A4 sheet (Save as PDF), like Finance receipts.

## Checks
- Part 2: `tsc --noEmit` and `eslint src --max-warnings 0` clean; full suite 596 tests pass, 15 skipped (24 new: 17 engine, 7 ledger flows in `services/__tests__/billingLedger.test.ts`).
- Part 2 in a headless browser (no console errors): Invoices page and detail; New Invoice issues SOS-2082-00033 with Rs 11,300 (VAT on Rs 10,000); verifying a slip collapses its row; Everest pays its first invoice with mock eSewa → invoice paid, subscription active, platform notified; a failed Fonepay QR payment is retried with Khalti; Himalayan's bank slip is matched and verified → paid; void with the 2-step code; Overview and the subscription ledger card.
- Ledger tests also cover: renewal auto-generated within 15 days with correct VAT and no duplicates; Himalayan upgrade → proration invoice; void and credit note leave the issued invoice unchanged and are audited; numbering gap-free per FY.
- Part 1: `tsc --noEmit` and `eslint src --max-warnings 0` clean; `src/lib/billing` 25 tests pass.
- Driven in a headless browser on the dev server: every billing page renders without console errors; change plan → school shows the new plan; suspend (2-step) → school suspended on the Schools page; plan module change → school gains the module; phone width has no sideways scroll.

## Blockers / open
- The task description ended mid-Step 6 ("…features"); the rest of Step 6 and the Subscriptions pages were built from the route list in Step 4. Check them against the full brief.
- "Send reminder" only records an audit entry for now; real reminders arrive with dunning (Part 3).
- Outstanding links to `/platform/billing/invoices?status=open` (shown as an "Unpaid" tab).
- Part 2: school notifications are in memory per school (lost on reload), as in the rest of the mock app; the email/SMS side is the platform outbox.
- Part 2: upgrade requests are stored and notified, but there is no platform list for them yet (Support or Part 3).
- Part 2: the dev "Platform date" moves the billing day too; automation runs on the next read of that day.
- History and audit times use the real clock, like the rest of the platform console, while billing dates use the demo's day (26 Nov 2025).
