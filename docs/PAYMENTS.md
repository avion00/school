# Payments: how real gateway integration must work

The frontend today uses mock adapters (`frontend/src/services/payments/`). This note is for whoever connects eSewa, Khalti, Fonepay, ConnectIPS (and later cards) for real.

## Rules

1. **Create and verify payments on the server only.** The browser asks our API to start a payment for invoice IDs; the server works out the amount from the invoices (never trust an amount from the browser), calls the gateway and returns a redirect URL or QR payload.
2. **No secrets in the frontend.** Merchant secrets, API keys and signing keys live in the server's secret store. The frontend never sees them, and they are never in this repository.
3. **Never mark an invoice paid because the browser came back.** A return to `returnUrl` only means "check now". The server verifies with the gateway (eSewa status API, Khalti lookup, Fonepay check, ConnectIPS validate) and only a verified, matching amount and reference marks the payment `succeeded`.
4. **Use callbacks/webhooks too.** Payers close tabs. Gateway callbacks (or a polling job for gateways without them) must reach the same verification code. Check the signature of every callback.
5. **Idempotency.** Every payment attempt has an idempotency key (the frontend sends one per attempt). The server stores it with a unique constraint: the same key twice returns the first result, so double clicks, retries and duplicate callbacks record one payment.
6. **Allocate on the server.** A verified payment is allocated to the invoices it was for, then the oldest open ones; anything left becomes credit on the subscription. Then the subscription lifecycle runs (trial → active, past-due / suspended → active) and the receipt is sent.
7. **Refunds** are server calls to the gateway with their own idempotency key, recorded as a `Refund` and audited. Only platform users with `platform.payments.manage`, after the 2-step check.

## Bank transfers

No gateway. The school uploads a slip (stored in private object storage, not public), the payment is `verifying`, and a platform user checks it against the bank statement before it is allocated. Rejections notify the school with the reason.

## Daily reconciliation

Each gateway settles to our bank account daily, net of fees. A daily job:

- downloads each gateway's settlement report;
- matches every settled transaction to a `succeeded` payment by gateway transaction ID;
- flags payments we marked succeeded that the gateway didn't settle, and settled transactions we have no payment for;
- records fees, so collected (gross) and received (net) both add up.

Unmatched items go to a reconciliation queue for the billing team; nothing is changed automatically.

## Statuses

`pending` (created, not paid) → `succeeded` | `failed`; bank transfers go `verifying` → `succeeded` | `failed`. After a refund: `refunded` or `partially-refunded`.

## Test mode

Each gateway has a test merchant. Keep test and live credentials separate per environment; the Payments page shows "Test mode" while test credentials are in use.
