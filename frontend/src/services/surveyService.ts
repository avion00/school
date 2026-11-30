/** Surveys & feedback: surveys, responses, results and comments. */
import { scopedService } from "@/services/tenantClient";
import { resolveAudience } from "@/lib/communication/audience";
import { pct } from "@/lib/communication/delivery";
import { audienceOf, commNow, commToday, db, directory, nextId, send, touch } from "@/services/commStore";
import { mockRequest, QUICK_DELAY, ServiceError } from "@/services/source";
import type { AudienceRule, Survey, SurveyQuestion, SurveyResults } from "@/types/communication";

const req = <T,>(build: () => T, empty: T) => mockRequest(build, empty, QUICK_DELAY);

function require(id: string): Survey {
  const s = db().surveys.find((x) => x.id === id);
  if (!s) throw new ServiceError("That survey no longer exists.");
  return s;
}

const closeExpired = () => {
  for (const s of db().surveys) if (s.status === "active" && s.closesAt < commToday()) s.status = "closed";
};

export interface SurveyKpis {
  active: number;
  responsesThisMonth: number;
  deltaPct: number;
  avgResponseRate: number;
  satisfaction: number | null;
}

function kpis(): SurveyKpis {
  closeExpired();
  const s = db();
  const month = commToday().slice(0, 7);
  const responses = s.responses.filter((r) => r.at.startsWith(month)).length;
  const live = s.surveys.filter((x) => x.status === "active" || x.status === "closed");
  const rates = live.map((x) => pct(x.responses, x.invited));
  const parent = s.surveys.find((x) => x.id === "sv-parent");
  const parentResults = parent ? results(parent.id) : null;
  const ratings = parentResults?.questions.filter((q) => q.average !== undefined).map((q) => q.average!) ?? [];
  return {
    active: s.surveys.filter((x) => x.status === "active").length,
    responsesThisMonth: responses,
    // October had 1,327 responses (summary figure; per-response records start in November).
    deltaPct: pct(responses - 1327, 1327),
    avgResponseRate: rates.length ? Math.round(rates.reduce((a, b) => a + b, 0) / rates.length) : 0,
    satisfaction: ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null,
  };
}

function results(id: string): SurveyResults {
  const sv = require(id);
  const rs = db().responses.filter((r) => r.surveyId === id);
  const questions = sv.questions.map((q) => {
    if (q.type === "rating") {
      const vals = rs.map((r) => r.answers[q.id]).filter((v): v is number => typeof v === "number");
      return { id: q.id, text: q.text, type: q.type, average: vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 0 };
    }
    if (q.type === "choice") {
      return { id: q.id, text: q.text, type: q.type, options: (q.options ?? []).map((label) => ({ label, count: rs.filter((r) => r.answers[q.id] === label).length })) };
    }
    return { id: q.id, text: q.text, type: q.type };
  });
  // Response rate by class: responses ÷ invited per section label.
  const reached = resolveAudience(sv.audience, directory()).contacts;
  const invitedBy = new Map<string, number>();
  for (const c of reached) {
    const label = c.detail.replace(/^Class /, "").split(",")[0];
    if (label) invitedBy.set(label, (invitedBy.get(label) ?? 0) + 1);
  }
  const answeredBy = new Map<string, number>();
  for (const r of rs) if (r.sectionLabel) answeredBy.set(r.sectionLabel, (answeredBy.get(r.sectionLabel) ?? 0) + 1);
  const byClass = [...invitedBy.entries()]
    .filter(([, n]) => n >= 5)
    .map(([label, n]) => ({ label, pct: pct(answeredBy.get(label) ?? 0, n) }))
    .sort((a, b) => b.pct - a.pct);
  const comments = rs
    .filter((r) => r.comment)
    .map((r) => {
      const ratings = Object.values(r.answers).filter((v): v is number => typeof v === "number");
      return { id: r.id, text: r.comment!, rating: ratings.length ? Math.round(ratings.reduce((a, b) => a + b, 0) / ratings.length) : null, sentiment: r.sentiment ?? "suggestion" };
    });
  return { surveyId: id, questions, byClass, comments };
}

export interface SurveyInput {
  title: string;
  audienceKind: Survey["audienceKind"];
  rules: AudienceRule[];
  audienceLabel?: string;
  anonymous: boolean;
  closesAt: string;
  questions: SurveyQuestion[];
}

function validate(i: SurveyInput) {
  if (!i.title.trim()) throw new ServiceError("Give the survey a title.");
  if (!i.questions.length) throw new ServiceError("Add at least one question.");
  if (i.questions.some((q) => !q.text.trim())) throw new ServiceError("Every question needs text.");
  if (i.questions.some((q) => q.type === "choice" && (q.options ?? []).filter((o) => o.trim()).length < 2)) throw new ServiceError("Multiple-choice questions need at least two options.");
  if (!i.closesAt || i.closesAt < commToday()) throw new ServiceError("Choose a closing date from today on.");
}

function save(i: SurveyInput, id: string | null, publish: boolean): Survey {
  validate(i);
  const audience = audienceOf(i.rules, i.audienceLabel);
  const invited = resolveAudience(audience, directory()).contacts.length;
  const s = db();
  const existing = id ? s.surveys.find((x) => x.id === id) : null;
  const next: Survey = {
    id: existing?.id ?? nextId("sv"),
    title: i.title.trim(),
    audience,
    audienceKind: i.audienceKind,
    anonymous: i.anonymous,
    status: publish ? "active" : (existing?.status ?? "draft"),
    opensAt: publish ? commToday() : (existing?.opensAt ?? commToday()),
    closesAt: i.closesAt,
    questions: i.questions.map((q) => ({ ...q, options: q.type === "choice" ? (q.options ?? []).filter((o) => o.trim()) : undefined })),
    invited,
    responses: existing?.responses ?? 0,
    icon: i.audienceKind === "teachers" ? "teacher" : i.audienceKind === "transport" ? "bus" : i.audienceKind === "students" ? "general" : "parents",
  };
  if (existing) Object.assign(existing, next);
  else s.surveys.unshift(next);
  if (publish) send({ kind: "message", source: "communication", trigger: "Survey", audience, channels: ["app"], content: { title: next.title, body: `Please take a minute to answer "${next.title}" in the app. It closes on ${next.closesAt}.${next.anonymous ? " Your answers are anonymous." : ""}` } });
  touch();
  return next;
}

export const surveyService = scopedService({
  list: () => req(() => { closeExpired(); return db().surveys.map((s) => ({ ...s })); }, []),
  kpis: () => req(kpis, null),
  get: (id: string) => req(() => ({ ...require(id) }), null),
  results: (id: string) => req(() => results(id), null),
  save: (i: SurveyInput, id: string | null, publish: boolean) => req(() => save(i, id, publish), null),
  publish: (id: string) =>
    req(() => {
      const sv = require(id);
      return save({ title: sv.title, audienceKind: sv.audienceKind, rules: sv.audience.rules, audienceLabel: sv.audience.label, anonymous: sv.anonymous, closesAt: sv.closesAt, questions: sv.questions }, id, true);
    }, null),
  close: (id: string) =>
    req(() => {
      require(id).status = "closed";
      touch();
    }, undefined),
  remind: (id: string) =>
    req(() => {
      const sv = require(id);
      if (sv.status !== "active") throw new ServiceError("Only active surveys can be reminded.");
      const answered = new Set(db().responses.filter((r) => r.surveyId === id && r.respondentId).map((r) => r.respondentId!));
      const ids = resolveAudience(sv.audience, directory()).contacts.map((c) => c.id).filter((x) => !answered.has(x));
      const m = send({ kind: "reminder", source: "communication", trigger: "Survey reminder", audience: audienceOf([{ kind: "people", ids }], `${ids.length} who haven't answered`, "static"), channels: ["app"], content: { title: `Reminder: ${sv.title}`, body: `A quick reminder to answer "${sv.title}" before ${sv.closesAt}.` } });
      return { recipients: m.recipientCount, at: commNow() };
    }, { recipients: 0, at: "" }),
});
