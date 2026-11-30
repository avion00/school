import { useCallback, useState, type ReactNode } from "react";

import { PrintDocumentContext } from "@/hooks/finance/usePrintDocument";
import { usePrint } from "@/hooks/usePrint";

/**
 * Holds the document being printed at page level. Printing narrows the page to
 * paper width, which can move or remount panels and drawers; the sheet must not
 * live inside them.
 */
export function PrintHost({ children }: { children: ReactNode }) {
  const { printing, print } = usePrint();
  const [sheet, setSheet] = useState<ReactNode>(null);
  const printDocument = useCallback(
    (next: ReactNode) => {
      setSheet(next);
      print();
    },
    [print],
  );
  return (
    <PrintDocumentContext.Provider value={printDocument}>
      {children}
      {printing && sheet}
    </PrintDocumentContext.Provider>
  );
}
