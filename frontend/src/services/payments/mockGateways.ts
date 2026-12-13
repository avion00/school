/**
 * Mock adapters for eSewa, Khalti, Fonepay (QR) and ConnectIPS. They answer
 * like the real ones (references, redirect URLs, QR payloads) and succeed,
 * fail or stay pending as the dev panel says. The card adapter is a disabled
 * placeholder.
 */
import { ServiceError } from "@/services/source";

import { getGatewayOutcome } from "./devOutcome";
import type { CreatedPayment, GatewayId, GatewayStatus, PaymentGateway, VerifiedPayment } from "./gateway";

const wait = (ms: number) => new Promise((r) => setTimeout(r, import.meta.env.MODE === "test" ? 0 : ms));
const token = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join("");

/** Created payments and their fixed outcome, by gateway reference. */
const created = new Map<string, { gateway: GatewayId; outcome: GatewayStatus; key: string }>();
const byKey = new Map<string, CreatedPayment>();

const FAIL: Record<GatewayId, string> = {
  esewa: "The payment was cancelled at eSewa.",
  khalti: "Khalti declined the payment: not enough balance.",
  fonepay: "The QR code expired before it was paid.",
  connectips: "The bank declined the payment.",
  card: "Card payments aren't available yet.",
};

function adapter(id: GatewayId, label: string, kind: "redirect" | "qr", refOf: () => string, txnOf: () => string, enabled = true): PaymentGateway {
  return {
    id, label, kind, enabled,
    async createPayment(input) {
      if (!enabled) throw new ServiceError(FAIL.card);
      if (input.amount <= 0) throw new ServiceError("Nothing to pay.");
      const again = byKey.get(input.idempotencyKey);
      if (again) return again;
      await wait(350);
      const gatewayRef = refOf();
      created.set(gatewayRef, { gateway: id, outcome: getGatewayOutcome(), key: input.idempotencyKey });
      const amount = (input.amount / 100).toFixed(2);
      const result: CreatedPayment =
        kind === "qr"
          ? { gatewayRef, qrPayload: `fonepay://pay?merchant=SCHOOLOS&amt=${amount}&ref=${gatewayRef}`, expiresIn: 120 }
          : { gatewayRef, redirectUrl: `https://${id === "esewa" ? "rc-epay.esewa.com.np/api/epay/main/v2/form" : id === "khalti" ? "test-pay.khalti.com/?pidx=" + gatewayRef : "uat.connectips.com/connectipswebgw/loginpage"}#mock` };
      byKey.set(input.idempotencyKey, result);
      return result;
    },
    async verifyPayment(gatewayRef): Promise<VerifiedPayment> {
      await wait(700);
      const c = created.get(gatewayRef);
      if (!c) return { status: "failed", failureReason: "The gateway doesn't know this payment." };
      if (c.outcome === "succeeded") return { status: "succeeded", gatewayTxnId: txnOf() };
      if (c.outcome === "pending") return { status: "pending" };
      return { status: "failed", failureReason: FAIL[id] };
    },
    async refund(paymentId) {
      await wait(400);
      return { status: getGatewayOutcome() === "failed" ? "failed" : "succeeded", refundRef: `RF-${id.toUpperCase()}-${paymentId.slice(-4)}-${token(4)}` };
    },
  };
}

export const GATEWAYS: Record<GatewayId, PaymentGateway> = {
  esewa: adapter("esewa", "eSewa", "redirect", () => `ESW-${token(10)}`, () => `000${Math.floor(1e6 + Math.random() * 9e6)}`),
  khalti: adapter("khalti", "Khalti", "redirect", () => token(22).toLowerCase(), () => token(18)),
  fonepay: adapter("fonepay", "Fonepay", "qr", () => `FP${Date.now().toString().slice(-10)}`, () => `FPT${token(9)}`),
  connectips: adapter("connectips", "ConnectIPS", "redirect", () => `CIPS-${token(8)}`, () => `${Math.floor(1e9 + Math.random() * 9e9)}`),
  card: adapter("card", "Card", "redirect", () => "", () => "", false),
};

export const gatewayFor = (id: GatewayId) => GATEWAYS[id];

/** Tests: forget created payments. */
export function resetMockGateways() {
  created.clear();
  byKey.clear();
}
