/** Message templates, shared by every module (Attendance › Alerts reads the same store). */
import { scopedService } from "@/services/tenantClient";
import { extractVariables, validateTemplate } from "@/lib/communication/templates";
import { commNow, db, nextId, touch } from "@/services/commStore";
import { mockRequest, QUICK_DELAY, ServiceError } from "@/services/source";
import type { SourceModule, Template } from "@/types/communication";

const req = <T,>(build: () => T, empty: T) => mockRequest(build, empty, QUICK_DELAY);

export interface TemplateQuery {
  source?: SourceModule | "all";
  search?: string;
}

function list(q: TemplateQuery): Template[] {
  const term = q.search?.trim().toLowerCase();
  return db()
    .templates.filter((t) => !q.source || q.source === "all" || t.source === q.source)
    .filter((t) => !term || t.name.toLowerCase().includes(term) || (t.body.en ?? "").toLowerCase().includes(term))
    .map((t) => ({ ...t, body: { ...t.body } }));
}

function save(t: Omit<Template, "id" | "variables" | "updatedAt"> & { id?: string }): Template {
  if (!t.name.trim()) throw new ServiceError("Give the template a name.");
  if (!t.body.en?.trim() && !t.body.ne?.trim()) throw new ServiceError("Write the template text.");
  for (const lang of ["en", "ne"] as const) {
    const body = t.body[lang];
    if (!body) continue;
    const check = validateTemplate(body, Object.fromEntries(extractVariables(body).map((v) => [v, "x"])));
    if (check.malformed) throw new ServiceError(`The ${lang === "en" ? "English" : "Nepali"} text has an unclosed { }.`);
    if (check.unknown.length) throw new ServiceError(`Unknown variable ${check.unknown.map((v) => `{${v}}`).join(", ")}. Pick one from the list.`);
  }
  const variables = [...new Set([...extractVariables(t.body.en ?? ""), ...extractVariables(t.body.ne ?? "")])];
  const s = db();
  const existing = t.id ? s.templates.find((x) => x.id === t.id) : null;
  const next: Template = { id: existing?.id ?? nextId("tpl"), name: t.name.trim(), source: t.source, channel: t.channel, body: { ...t.body }, variables, icon: t.icon, updatedAt: commNow() };
  if (existing) Object.assign(existing, next);
  else s.templates.push(next);
  touch();
  return next;
}

export const templateService = scopedService({
  list: (q: TemplateQuery = {}) => req(() => list(q), []),
  get: (id: string) => req(() => db().templates.find((t) => t.id === id) ?? null, null),
  save: (t: Omit<Template, "id" | "variables" | "updatedAt"> & { id?: string }) => req(() => save(t), null),
  remove: (id: string) =>
    req(() => {
      const s = db();
      if (s.automations.some((a) => a.templateId === id && a.enabled)) throw new ServiceError("An active automation uses this template. Switch it off or pick another template first.");
      s.templates = s.templates.filter((t) => t.id !== id);
      touch();
    }, undefined),
});

/** Sync read for other stores (attendance follow-up text). */
export function templateById(id: string) {
  return db().templates.find((t) => t.id === id) ?? null;
}
