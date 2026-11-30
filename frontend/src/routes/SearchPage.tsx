import { useEffect } from "react";
import { Navigate, useSearchParams } from "react-router-dom";

import { openSearch } from "@/services/helpBus";

/** Old /search links open the search palette over the home page. */
export function SearchPage() {
  const [params] = useSearchParams();
  const query = params.get("q") ?? "";
  useEffect(() => {
    // After the home page has taken over the screen.
    const timer = window.setTimeout(() => openSearch(query), 300);
    return () => void timer;
  }, [query]);
  return <Navigate to="/" replace />;
}
