/**
 * Opening the search palette and the help panel from anywhere (the shell owns
 * them; error and 404 pages only ask).
 */
export interface SupportPrefill {
  page: string;
  code?: string;
}

export type ShellRequest = { type: "search"; query?: string } | { type: "help" } | { type: "support"; prefill: SupportPrefill };

const listeners = new Set<(request: ShellRequest) => void>();

export function onShellRequest(listener: (request: ShellRequest) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const send = (request: ShellRequest) => listeners.forEach((l) => l(request));

export const openSearch = (query?: string) => send({ type: "search", query });
export const openHelp = () => send({ type: "help" });
export const openSupport = (prefill: SupportPrefill) => send({ type: "support", prefill });
