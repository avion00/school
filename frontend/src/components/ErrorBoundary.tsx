import { Component, Fragment, type ErrorInfo, type ReactNode } from "react";

import { ServerErrorView } from "@/components/system/ServerErrorView";
import { errorCode, reportError } from "@/services/errorLog";

/** After a deploy, an open tab may ask for a page chunk that no longer exists. */
export function isChunkLoadError(error: unknown): boolean {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError/i.test(text);
}

interface Props {
  children: ReactNode;
  /** Change it (e.g. the pathname) to clear the error when the user navigates. */
  resetKey?: unknown;
  /** "page": keep the app shell and show the error in the content area. */
  variant?: "page" | "app";
}

interface State {
  error: Error | null;
  code: string;
  /** Goes up on "Try again", so the page is mounted afresh. */
  attempt: number;
}

/**
 * Contains a crash to the part of the screen that failed: one broken page no
 * longer blanks the whole app, and the sidebar keeps working so the user can
 * navigate away (which clears the error).
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, code: "", attempt: 0 };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error, code: errorCode() };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // The console (and error trackers) get the stack; the audit log gets the code.
    if (import.meta.env.DEV) console.warn("Component stack:", info.componentStack);
    reportError(error, this.state.code, window.location.pathname);
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  retry = () => this.setState((s) => ({ error: null, attempt: s.attempt + 1 }));

  render() {
    const { error, code, attempt } = this.state;
    if (!error) return <Fragment key={attempt}>{this.props.children}</Fragment>;
    return <ServerErrorView code={code} page={window.location.pathname} onRetry={this.retry} standalone={this.props.variant === "app"} stale={isChunkLoadError(error)} />;
  }
}
