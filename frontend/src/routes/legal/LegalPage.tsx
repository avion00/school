/**
 * `/legal/:doc`: a policy's latest published version, readable without
 * signing in (linked from the sign-in page, footers and the acceptance prompt).
 */
import { useSyncExternalStore } from "react";
import { ArrowLeft, MapPin, ScrollText } from "lucide-react";
import { Link, Navigate, useParams } from "react-router-dom";

import { Card } from "@/components/ui/card";
import { useBrowserTab } from "@/hooks/useBrowserTab";
import { useProduct } from "@/hooks/useProduct";
import { formatDate } from "@/lib/format";
import { latestVersion, LEGAL_DOCS, type LegalDocId } from "@/lib/settings/platform/ops";
import { platformSetting, subscribeEnforced } from "@/services/platform/enforcedRules";
import { opsState, opsVersion, subscribeOps } from "@/services/platform/platformOpsStore";

const residency = () => platformSetting("data.residency", "");

export function LegalPage() {
  const { doc = "" } = useParams();
  useSyncExternalStore(subscribeOps, opsVersion, opsVersion);
  const where = useSyncExternalStore(subscribeEnforced, residency, residency);
  const product = useProduct();
  const info = LEGAL_DOCS.find((d) => d.id === doc);
  useBrowserTab(info ? `${info.title} · ${product.productName}` : product.productName, product.favicon);
  if (!info) return <Navigate to="/legal/terms" replace />;
  const latest = latestVersion(opsState().legal[doc as LegalDocId].versions);

  return (
    <div className="min-h-dvh bg-surface-muted/40 px-4 py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <Link to="/login" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
          <ArrowLeft aria-hidden className="h-4 w-4" />
          Back to {product.productName}
        </Link>
        <Card className="p-card sm:p-8">
          <div className="flex items-start gap-3">
            <ScrollText aria-hidden className="mt-1 h-6 w-6 shrink-0 text-primary" />
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight text-fg">{info.title}</h1>
              {latest && (
                <p className="mt-1 text-sm text-fg-muted">
                  Version {latest.version} · {formatDate(latest.publishedAt)}
                </p>
              )}
            </div>
          </div>
          <div className="mt-6 space-y-4 text-body leading-relaxed text-fg">
            {(latest?.body ?? "This document hasn't been published yet.").split(/\n{2,}/).map((para, i) => (
              <p key={i} className="whitespace-pre-line">
                {para}
              </p>
            ))}
          </div>
          {where && (
            <p className="mt-8 flex items-center gap-2 border-t border-border pt-4 text-sm text-fg-muted">
              <MapPin aria-hidden className="h-4 w-4 shrink-0" />
              {where}
            </p>
          )}
        </Card>
        <nav aria-label="Policies" className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm">
          {LEGAL_DOCS.map((d) => (
            <Link key={d.id} to={`/legal/${d.id}`} aria-current={d.id === doc ? "page" : undefined} className={d.id === doc ? "font-semibold text-fg" : "text-primary hover:underline"}>
              {d.title}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
