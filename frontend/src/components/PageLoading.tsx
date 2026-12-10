/**
 * The content area while a page's code downloads on a first load or reload.
 * Deliberately empty: <TopProgress> shows progress, and the only skeleton a
 * user sees is the page's own, shaped like the data it is waiting for.
 * (Between pages the previous page stays on screen instead.)
 */
export function PageLoading() {
  return <div aria-busy="true" aria-label="Loading page" className="min-h-[60vh]" />;
}
