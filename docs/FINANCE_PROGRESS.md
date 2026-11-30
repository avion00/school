# Fees & Finance: progress

Code lives in `frontend/src` (see COMPONENTS.md › Fees & Finance). The repo has no commits yet.

## Decisions
- Mock "today" is 26 Nov 2025 (`FINANCE_TODAY` in `mocks/finance.ts`).
- Money is integer paisa everywhere in finance; `formatMoney()` in `lib/finance/money.ts`.
- Totals are computed from records. Where the design images disagree, the computed figure wins.
- The old server-backed `/billing/*` screens are unchanged and still work by URL (an e2e flow
  uses them). The sidebar, dashboard links and profile "Collect Fee" now lead to `/finance`.
- Dues = unpaid bills of months that have started. Months billed early are payable but not owed.

## Batches
| Batch | Scope | Status |
|---|---|---|
| A | tokens, types, engine + tests, mocks, store/service, hooks, routes/nav | done |
| B | Hub, Collect Fee, Payments & Invoices | done |
| C | Fee Structure, Assign Fees, Dues | done |
| D | Reconciliation, Expenses, Reports, Settings & Audit | done |
| E | feeStatusService, Dashboard, Student Profile / List, visual pass | done |

## Pages
| # | Page | Route | Status | Notes |
|---|---|---|---|---|
| 1 | Hub | `/finance` | done | Past months show monthly totals only |
| 2 | Fee Structure | `/finance/structure` | done | Class 8 has 118 students in the roster (design: 126) |
| 3 | Assign Fees | `/finance/assign` | done |  |
| 4 | Collect Fee | `/finance/collect` | done |  |
| 5 | Payments & Invoices | `/finance/payments` | done |  |
| 6 | Dues & Reminders | `/finance/dues` | done |  |
| 7 | Reconciliation | `/finance/reconciliation` | done |  |
| 8 | Expenses | `/finance/expenses` | done |  |
| 9 | Reports | `/finance/reports` | done | Individual records start Nov 2025 |
| 10 | Settings & Audit | `/finance/settings` | done |  |

## Open issues (need the backend or a decision)
- BS dates are month names only (April = Baisakh); day-level AD/BS conversion is not done.
  Fiscal year turns on 17 July as an approximation of Shrawan 1.
- Everything is in memory: a reload resets finance data.
- "Send receipt", reminders and scheduled reports are simulated; nothing is sent.
- Payroll and Vendors have no finance page; they remain at `/billing/payroll` and `/billing/vendors`.
- Parent and student portals still show server fee data, not this store.
- A scheduled late-fee run applies only through "Apply now" (the demo date never reaches 1 Dec).
- Main bundle grew with the finance store (dashboard and students read it eagerly); not measured.
- The Playwright e2e suite (needs the Django backend) was not run.
