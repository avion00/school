import { createContext, useContext, type ReactNode } from "react";

/** Provided by `PrintHost` (every FinancePage has one). */
export const PrintDocumentContext = createContext<(sheet: ReactNode) => void>(() => {});

/** `printDocument(<PrintSheet>…)` opens the print dialog with only that sheet. */
export const usePrintDocument = () => useContext(PrintDocumentContext);
