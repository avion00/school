/** Prints one invoice on A4 (the print dialog also saves it as PDF). */
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { InvoicePrintSheet } from "@/components/platform/billing/InvoiceDocument";
import { usePrint } from "@/hooks/usePrint";
import { ledgerService, type InvoiceDetail } from "@/services/platform/billingLedger";

export function useInvoicePrint() {
  const { printing, print } = usePrint();
  const [detail, setDetail] = useState<InvoiceDetail | null>(null);
  const printInvoice = useCallback(
    (id: string) => {
      try {
        const d = ledgerService.invoice(id);
        if (!d) return void toast.error("That invoice no longer exists.");
        setDetail(d);
        print();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Couldn't open the invoice.");
      }
    },
    [print],
  );
  return { printInvoice, sheet: printing && detail ? <InvoicePrintSheet d={detail} /> : null };
}
