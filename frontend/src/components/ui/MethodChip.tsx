import { CreditCard, Fingerprint, MapPin, PenLine, QrCode, ScanFace, Wifi, type LucideIcon } from "lucide-react";

import { PAYMENT_METHOD } from "@/lib/finance/paymentMethods";
import { cn } from "@/lib/utils";
import type { PaymentMethodId } from "@/types/finance";

/** Teacher check-ins (qr, biometric, app) and student gate devices (face, rfid). */
export type CheckInMethodKind = "qr" | "biometric" | "app-geo" | "wifi" | "manual" | "face" | "rfid";

const isPayment = (method: CheckInMethodKind | PaymentMethodId): method is PaymentMethodId => method in PAYMENT_METHOD;

const CHECK_IN_METHOD: Record<CheckInMethodKind, { label: string; icon: LucideIcon }> = {
  qr: { label: "QR", icon: QrCode },
  biometric: { label: "Biometric", icon: Fingerprint },
  "app-geo": { label: "App · Geo", icon: MapPin },
  wifi: { label: "App · Wi-Fi", icon: Wifi },
  manual: { label: "Manual", icon: PenLine },
  face: { label: "Face ID", icon: ScanFace },
  rfid: { label: "RFID", icon: CreditCard },
};

/**
 * How someone checked in, or how a fee was paid: icon (or colour dot) + label
 * in a quiet pill. `bare` drops the pill (inline, e.g. inside a feed row).
 */
export function MethodChip({ method, bare, className }: { method: CheckInMethodKind | PaymentMethodId; bare?: boolean; className?: string }) {
  const payment = isPayment(method) ? PAYMENT_METHOD[method] : null;
  const m = payment ?? CHECK_IN_METHOD[method as CheckInMethodKind];
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-fg", !bare && "h-7 rounded-pill bg-surface-muted px-3", className)}>
      {payment ? <span aria-hidden className={cn("h-2 w-2 rounded-pill", payment.dot)} /> : <m.icon className="h-3.5 w-3.5 text-fg-muted" aria-hidden />}
      {m.label}
    </span>
  );
}
