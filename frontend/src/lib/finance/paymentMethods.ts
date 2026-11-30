import { Banknote, CreditCard, Landmark, QrCode, ReceiptText, Smartphone, Wallet, type LucideIcon } from "lucide-react";

import type { PaymentMethodId } from "@/types/finance";

/** How money was paid. Text chips with a colour dot (--color-pay-*), no brand logos. */
export const PAYMENT_METHOD: Record<PaymentMethodId, { label: string; icon: LucideIcon; dot: string; color: string }> = {
  cash: { label: "Cash", icon: Banknote, dot: "bg-pay-cash", color: "hsl(var(--color-pay-cash))" },
  esewa: { label: "eSewa", icon: Wallet, dot: "bg-pay-esewa", color: "hsl(var(--color-pay-esewa))" },
  khalti: { label: "Khalti", icon: Smartphone, dot: "bg-pay-khalti", color: "hsl(var(--color-pay-khalti))" },
  fonepay: { label: "Fonepay", icon: QrCode, dot: "bg-pay-fonepay", color: "hsl(var(--color-pay-fonepay))" },
  connectips: { label: "ConnectIPS", icon: CreditCard, dot: "bg-pay-connectips", color: "hsl(var(--color-pay-connectips))" },
  bank: { label: "Bank", icon: Landmark, dot: "bg-pay-bank", color: "hsl(var(--color-pay-bank))" },
  cheque: { label: "Cheque", icon: ReceiptText, dot: "bg-pay-cheque", color: "hsl(var(--color-pay-cheque))" },
};
