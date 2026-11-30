/** Search only finds what the person could open, and records within their scope. */
import { can, scopeFor, type AccessSubject, type EvaluateOptions } from "@/lib/access/evaluate";
import { moduleOf } from "@/lib/access/permissions";
import { canOpen } from "@/lib/access/routes";
import { isClassLevel, scopeAllows } from "@/lib/access/scope";

import type { SearchDoc } from "./types";

export function mayFind(doc: SearchDoc, user: AccessSubject, options?: EvaluateOptions): boolean {
  if (doc.byRoute) return canOpen(user, doc.route.split("?")[0], options) && (!doc.permission || can(user, doc.permission, undefined, options));
  if (!doc.permission) return true;
  if (!can(user, doc.permission, undefined, options)) return false;
  const scope = scopeFor(user, moduleOf(doc.permission), options);
  if (doc.level === "school") return scope.all;
  if (doc.level === "class" && !isClassLevel(scope)) return false;
  return !doc.resource || scopeAllows(scope, user.links, doc.resource);
}
