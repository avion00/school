/**
 * How the app talks to payment gateways. Mock adapters only: real payments
 * are created and verified on the server (see docs/PAYMENTS.md). Secrets never
 * live in the frontend.
 */
import type { Paisa } from "@/types/finance";
import type { PaymentMethod } from "@/types/billing";

export type GatewayId = "esewa" | "khalti" | "fonepay" | "connectips" | "card";
export type GatewayStatus = "succeeded" | "failed" | "pending";

export interface CreatePaymentInput {
  invoiceIds: string[];
  amount: Paisa;
  /** Where the gateway sends the payer back to. */
  returnUrl: string;
  /** The same key twice returns the same gateway reference. */
  idempotencyKey: string;
}

export interface CreatedPayment {
  /** Redirect gateways (eSewa, Khalti, ConnectIPS). */
  redirectUrl?: string;
  /** QR gateways (Fonepay): what the code encodes. */
  qrPayload?: string;
  /** Seconds a QR stays valid. */
  expiresIn?: number;
  gatewayRef: string;
}

export interface VerifiedPayment {
  status: GatewayStatus;
  gatewayTxnId?: string;
  failureReason?: string;
}

export interface PaymentGateway {
  id: GatewayId;
  label: string;
  /** How the payer pays: sent to a page, or scans a code. */
  kind: "redirect" | "qr";
  enabled: boolean;
  createPayment(input: CreatePaymentInput): Promise<CreatedPayment>;
  verifyPayment(gatewayRef: string): Promise<VerifiedPayment>;
  refund(paymentId: string, amount: Paisa): Promise<{ status: GatewayStatus; refundRef: string }>;
}

export const GATEWAY_METHODS: readonly PaymentMethod[] = ["esewa", "khalti", "fonepay", "connectips", "card"];
export const isGatewayMethod = (m: PaymentMethod): m is GatewayId => GATEWAY_METHODS.includes(m);
