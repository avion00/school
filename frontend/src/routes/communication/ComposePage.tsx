import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { CalendarClock, Eye, Globe, Mail, Megaphone, MessageSquare, Moon, Paperclip, Radio, Save, Send, Settings2, Smartphone, Sparkles, X } from "lucide-react";
import { toast } from "sonner";

import { AiSuggestionBox } from "@/components/communication/CommBits";
import { AudienceField } from "@/components/communication/compose/AudienceField";
import { QUICK, labelOfRules } from "@/components/communication/compose/audienceOptions";
import { CommPage } from "@/components/communication/CommPage";
import { CHANNEL, NOTICE_CATEGORY, clock, commPaths, fmtCount, longDate } from "@/components/communication/meta";
import { AppScreen, EmailScreen, SmsScreen } from "@/components/communication/PhoneScreens";
import { SuccessCheck } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DateInput } from "@/components/ui/DateInput";
import { Dropdown } from "@/components/ui/Dropdown";
import { FileRow } from "@/components/ui/FileDropzone";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { CountUp } from "@/components/ui/CountUp";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { plainText } from "@/lib/communication/markup";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { TimeSelect } from "@/components/ui/TimeSelect";
import { useBestTime, useCommNow, useCompose, useNotice, useOutboxMessage, useSendEstimate } from "@/hooks/communication/useCommunication";
import { useUrlState } from "@/hooks/useUrlState";
import { addDays } from "@/lib/communication/time";
import { cn } from "@/lib/utils";
import { aiService } from "@/services/aiService";
import type { ComposeType } from "@/services/messagingService";
import type { RewriteMode } from "@/types/ai";
import type { AudienceRule, Attachment, Channel, LanguageMode, NoticeCategory } from "@/types/communication";
import { useQuietHoursText } from "@/hooks/settings/useQuietHoursText";
import { useSchoolSetting } from "@/hooks/settings/useSettings";
import { schoolSetting } from "@/services/settingsStore";

const TYPES: { value: ComposeType; label: string; icon: typeof Megaphone }[] = [
  { value: "notice", label: "Notice", icon: Megaphone },
  { value: "message", label: "Message", icon: MessageSquare },
  { value: "sms", label: "SMS only", icon: Smartphone },
  { value: "email", label: "Email", icon: Mail },
];

/** Channels chosen first for each type: Settings › Messaging for notices and messages. */
const defaultChannels = (type: ComposeType): Channel[] => (type === "sms" ? ["sms"] : type === "email" ? ["email"] : [...schoolSetting("messaging.channels")[type]]);
const AI_MODES: { mode: RewriteMode; label: string }[] = [
  { mode: "improve", label: "Improve" },
  { mode: "shorten", label: "Shorten" },
  { mode: "friendlier", label: "Make friendlier" },
];

type AiState = { open: boolean; loading: boolean; text: string; target: "body" | "ne" | "draft" | "sms"; title?: string };

/** Communication › Compose: one composer for notices, app messages, SMS and email. */
export function ComposePage() {
  const navigate = useNavigate();
  const now = useCommNow(60_000);
  const [url, setUrl] = useUrlState({ type: "notice", draft: "", to: "", title: "", body: "" });
  const type = (TYPES.some((t) => t.value === url.type) ? url.type : "notice") as ComposeType;

  // `to` is a quick audience id, or "people:id1,id2" for named people (e.g. "Reach out" from Parents).
  const [rules, setRules] = useState<AudienceRule[]>(() => {
    if (url.to.startsWith("people:")) {
      const ids = url.to.slice(7).split(",").filter(Boolean);
      return ids.length ? [{ kind: "people", ids }] : [];
    }
    return QUICK.find((q) => q.id === url.to)?.rules ?? [];
  });
  const [title, setTitle] = useState(url.title);
  const [body, setBody] = useState(url.body);
  const [bodyNe, setBodyNe] = useState("");
  const [smsOverride, setSmsOverride] = useState("");
  const [channels, setChannels] = useState<Channel[]>(() => defaultChannels(type));
  const defaultFallback = useSchoolSetting("messaging.fallbackHours");
  const quiet = useQuietHoursText();
  const [fallback, setFallback] = useState<number | null>(() => schoolSetting("messaging.fallbackHours") || null);
  const [lang, setLang] = useState<LanguageMode>(() => (schoolSetting("messaging.language") === "ne" ? "ne" : "per-parent"));
  const [category, setCategory] = useState<NoticeCategory>("general");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [pin, setPin] = useState(false);
  const [ack, setAck] = useState(false);
  const [rsvp, setRsvp] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("18:30");
  const [preview, setPreview] = useState<"app" | "sms" | "email">("app");
  const [ai, setAi] = useState<AiState>({ open: false, loading: false, text: "", target: "body" });
  const [bodyVersion, setBodyVersion] = useState(0);
  const [tried, setTried] = useState(false);
  const [confirm, setConfirm] = useState<null | "now" | "schedule">(null);
  const [done, setDone] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const compose = useCompose();

  // Type → sensible channels (the user can still change them).
  const lastType = useRef(type);
  useEffect(() => {
    if (lastType.current !== type) {
      setChannels(defaultChannels(type));
      lastType.current = type;
    }
  }, [type]);

  // Editing a draft.
  const draft = useOutboxMessage(url.draft && !url.draft.startsWith("nt-") ? url.draft : null);
  const draftNotice = useNotice(url.draft.startsWith("nt-") ? url.draft : null);
  const loadedDraft = useRef("");
  useEffect(() => {
    const n = draftNotice.data;
    if (!n || loadedDraft.current === n.id) return;
    loadedDraft.current = n.id;
    setRules(n.audience.rules);
    setTitle(n.title);
    setBody(n.body);
    setBodyNe(n.bodyNe ?? "");
    setChannels(n.channels);
    setCategory(n.category);
    setAttachments(n.attachments);
    setPin(n.pinned);
    setAck(n.requireAck);
    setRsvp(n.rsvp);
  }, [draftNotice.data]);
  useEffect(() => {
    const m = draft.data;
    if (!m || loadedDraft.current === m.id) return;
    loadedDraft.current = m.id;
    setRules(m.audience.rules);
    setTitle(m.content.title);
    setBody(m.content.body);
    setBodyNe(m.content.bodyNe ?? "");
    setChannels(m.channels);
    setLang(m.language);
    setAttachments(m.attachments);
    setFallback(m.fallbackAfterHours);
  }, [draft.data]);

  const smsText = smsOverride || (type === "sms" ? body : `${title ? `${title}: ` : ""}${plainText(body).replace(/\s+/g, " ").trim()}`.trim());
  // App + SMS with a fallback: SMS goes only to parents without the app now, and later to those who haven't read it.
  const smartFallback = channels.includes("app") && channels.includes("sms") && fallback !== null;
  const sendChannels = smartFallback ? channels.filter((c) => c !== "sms") : channels;
  const estimate = useSendEstimate(rules, sendChannels, smsText);
  const bestTime = useBestTime();
  const suggestion = useQuery({ queryKey: ["comm", "best-time-ai", !!bestTime.data], queryFn: () => aiService.suggestBestTime(bestTime.data!), enabled: !!bestTime.data, staleTime: Infinity });

  const errors = {
    rules: tried && !rules.length ? "Choose who should get this." : undefined,
    title: tried && type !== "sms" && !title.trim() ? "Add a title." : undefined,
    body: tried && !body.trim() ? "Write the message first." : undefined,
    channels: tried && !channels.length ? "Turn on at least one channel." : undefined,
  };
  const valid = !!rules.length && (type === "sms" || !!title.trim()) && !!body.trim() && channels.length > 0;
  const scheduledAt = date ? `${date}T${time}:00` : null;

  const toggleChannel = (ch: Channel, on: boolean) => setChannels((c) => (on ? [...new Set([...c, ch])] : c.filter((x) => x !== ch)));

  /* ── AI ── */
  const runAi = async (target: AiState["target"], run: () => Promise<string | { title: string; body: string }>) => {
    setAi({ open: true, loading: true, text: "", target });
    try {
      const r = await run();
      setAi(typeof r === "string" ? { open: true, loading: false, text: r, target } : { open: true, loading: false, text: r.body, title: r.title, target });
    } catch {
      setAi((a) => ({ ...a, open: false, loading: false }));
      toast.error("The AI assistant didn't answer. Try again.");
    }
  };
  const applySuggestion = () => {
    if (ai.target === "sms") {
      setSmsOverride(ai.text);
      setPreview("sms");
    } else if (ai.target === "ne") {
      setBodyNe(ai.text);
      if (lang === "en") setLang("per-parent");
    } else {
      setBody(ai.text);
      if (ai.title && !title.trim()) setTitle(ai.title);
      setBodyVersion((v) => v + 1);
    }
    setAi((a) => ({ ...a, open: false }));
  };

  // Switching to Nepali translates once (a suggestion the admin reviews in the Nepali box).
  const changeLang = (v: LanguageMode) => {
    setLang(v);
    if (v !== "en" && !bodyNe && body.trim()) void aiService.translate(body, "ne").then(setBodyNe).catch(() => undefined);
  };

  /* ── Send ── */
  const input = (draftOnly: boolean, when: string | null) => ({
    type,
    rules,
    audienceLabel: labelOfRules(rules),
    title: type === "sms" ? title || body.slice(0, 40) : title,
    body,
    bodyNe: lang === "en" ? undefined : bodyNe || undefined,
    sms: smsOverride || undefined,
    channels: sendChannels,
    language: lang,
    attachments,
    pin: type === "notice" && pin,
    requireAck: ack,
    rsvp,
    category,
    scheduledAt: when,
    draft: draftOnly,
    fallbackAfterHours: smartFallback ? fallback : null,
    draftId: url.draft || null,
  });

  const saveDraft = () => {
    if (!body.trim() && !title.trim()) {
      toast.error("Write something before saving a draft.");
      return;
    }
    if (!rules.length) {
      setTried(true);
      return;
    }
    compose.mutate(input(true, null), {
      onSuccess: (r) => {
        toast.success("Draft saved.");
        setUrl({ draft: r.messageId });
        loadedDraft.current = r.messageId;
      },
    });
  };

  const ask = (kind: "now" | "schedule") => {
    setTried(true);
    if (!valid) {
      toast.error("Fill in the highlighted fields first.");
      return;
    }
    if (kind === "schedule" && !date) {
      dateRef.current?.focus();
      toast.message("Pick a date and time to schedule.");
      return;
    }
    setConfirm(kind);
  };

  const send = () => {
    compose.mutate(input(false, confirm === "schedule" ? scheduledAt : null), {
      onSuccess: (r) => {
        setDone(r.messageId);
        const held = r.held && quiet ? ` Quiet hours: it goes out at ${quiet.until}.` : "";
        toast.success(confirm === "schedule" ? `Scheduled for ${longDate(date)}, ${clock(`0000-00-00T${time}`)}.` : `Sending to ${fmtCount(estimate.recipients)} people.${held}`);
        window.setTimeout(() => navigate(r.status === "scheduled" || confirm === "schedule" ? commPaths.campaigns() : commPaths.campaigns(r.messageId)), 900);
      },
    });
  };

  const bestLabel = suggestion.data ? clock(`0000-00-00T${suggestion.data.time}`) : null;
  const pickBest = () => {
    if (!suggestion.data) return;
    const today = now.slice(0, 10);
    setDate(now.slice(11, 16) < suggestion.data.time ? today : addDays(today, 1));
    setTime(suggestion.data.time);
  };

  const chip = type === "notice" ? NOTICE_CATEGORY[category] : { label: type === "message" ? "Message" : type === "sms" ? "SMS" : "Email", tone: "brand" as const };
  const firstAttachment = attachments[0] ?? null;

  const header = (
    <>
        <Button variant="outline-primary" shape="pill" size="lg" onClick={saveDraft} loading={compose.isPending && !confirm}>
          <Save aria-hidden />
          Save Draft
        </Button>
        <Button variant="outline-primary" shape="pill" size="lg" onClick={() => ask("schedule")}>
          <CalendarClock aria-hidden />
          Schedule
        </Button>
        <Button shape="pill" size="lg" onClick={() => ask("now")}>
          <Send aria-hidden />
          Send Now
        </Button>
    </>
  );

  return (
    <CommPage crumbs={[{ label: "Compose" }]} title="Compose" description="One composer for notices, app messages, SMS and email." actions={header}>
      <div className="grid gap-grid xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        {/* ── Form ── */}
        <Card className="space-y-5 p-card">
          <SegmentedControl ariaLabel="What are you sending?" variant="pills" size="md" value={type} onChange={(v) => setUrl({ type: v })} options={TYPES.map((t) => ({ value: t.value, label: t.label, icon: t.icon }))} />

          <FormField label="To" required error={errors.rules}>
            <AudienceField rules={rules} onChange={setRules} reaching={estimate.recipients} duplicates={estimate.duplicates} invalid={!!errors.rules} />
          </FormField>

          {type !== "sms" && (
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
              <FormField label="Title" required error={errors.title}>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} inputSize="lg" placeholder="e.g. Parent-Teacher Meeting on Friday" />
              </FormField>
              {type === "notice" && (
                <FormField label="Category">
                  <Dropdown
                    label="Category"
                    value={category}
                    onSelect={(v) => setCategory(v as NoticeCategory)}
                    items={(Object.keys(NOTICE_CATEGORY) as NoticeCategory[]).filter((c) => c !== "emergency").map((c) => ({ value: c, label: NOTICE_CATEGORY[c].label }))}
                    trigger={
                      <Button variant="outline" className="h-12 w-full justify-between">
                        {NOTICE_CATEGORY[category].label}
                      </Button>
                    }
                  />
                </FormField>
              )}
            </div>
          )}

          <FormField label={type === "sms" ? "SMS text" : "Message"} required error={errors.body}>
            <motion.div key={bodyVersion} initial={bodyVersion ? { opacity: 0.4 } : false} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
              <RichTextEditor
                label={type === "sms" ? "SMS text" : "Message"}
                value={body}
                onChange={setBody}
                invalid={!!errors.body}
                rows={type === "sms" ? 4 : 6}
                placeholder={type === "sms" ? "Keep it short: 160 characters is one SMS." : "Dear Parents,\n…"}
                onAttach={type === "sms" ? undefined : () => fileInput.current?.click()}
                footer={
                  <div className="flex flex-wrap items-center gap-2 border-t border-border bg-ai-light/40 px-3 py-2">
                    <Button variant="ai" size="sm" shape="pill" onClick={() => runAi("draft", () => aiService.draftNotice(title || body || "school update"))}>
                      <Sparkles aria-hidden />
                      Write with AI
                    </Button>
                    {AI_MODES.map((m) => (
                      <Button key={m.mode} variant="ai-outline" size="sm" shape="pill" disabled={!body.trim()} onClick={() => runAi("body", () => aiService.rewrite(body, m.mode))}>
                        {m.label}
                      </Button>
                    ))}
                    <Button variant="ai-outline" size="sm" shape="pill" disabled={!body.trim()} onClick={() => runAi("ne", () => aiService.translate(body, "ne"))}>
                      Translate to Nepali
                    </Button>
                    {channels.includes("sms") && type !== "sms" && (
                      <Button variant="ai-outline" size="sm" shape="pill" disabled={!body.trim()} onClick={() => runAi("sms", () => aiService.toSms(`${title}. ${plainText(body)}`))}>
                        Shorten for SMS
                      </Button>
                    )}
                  </div>
                }
              />
            </motion.div>
          </FormField>

          <AiSuggestionBox
            open={ai.open}
            loading={ai.loading}
            text={ai.text}
            onUse={applySuggestion}
            onDismiss={() => setAi((a) => ({ ...a, open: false }))}
          />

          {type !== "sms" && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 text-sm text-fg-muted">
                <Paperclip className="h-4 w-4" aria-hidden />
                Attachments:
              </span>
              {attachments.map((a) => (
                <FileRow key={a.id} name={a.name} size={a.size} status="Attached" onRemove={() => setAttachments((list) => list.filter((x) => x.id !== a.id))} className="w-auto min-w-[14rem]" />
              ))}
              <Button variant="outline-primary" size="sm" shape="pill" onClick={() => fileInput.current?.click()}>
                + Add file
              </Button>
              <input
                ref={fileInput}
                type="file"
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setAttachments((list) => [...list, { id: `att-${Date.now()}`, name: f.name, size: f.size }]);
                  e.target.value = "";
                }}
              />
            </div>
          )}

          <div className="flex flex-wrap gap-x-6 gap-y-3 border-t border-border pt-4">
            {type === "notice" && <ToggleRow label="Pin on notice board" checked={pin} onChange={setPin} />}
            <ToggleRow label="Require acknowledgement" checked={ack} onChange={setAck} />
            <ToggleRow label="Collect RSVP" checked={rsvp} onChange={setRsvp} />
          </div>
        </Card>

        {/* ── Side ── */}
        <div className="space-y-grid">
          <Card
            title="Channels"
            icon={Radio}
            actions={
              <StatusChip tone="success" dot>
                Live
              </StatusChip>
            }
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="group" aria-label="Channels">
              {(["app", "sms", "email", "voice"] as Channel[]).map((ch) => {
                const c = CHANNEL[ch];
                const Icon = c.icon;
                const on = channels.includes(ch);
                return (
                  <div key={ch} className={cn("flex min-h-28 flex-col justify-between rounded-tile border p-3 transition-colors duration-fast", on ? cn(c.soft, "border-transparent") : "border-border bg-surface")}>
                    <Icon className={cn("h-5 w-5", on ? c.text : "text-fg-muted")} aria-hidden />
                    <div>
                      <p className="text-sm font-semibold text-fg">{c.label}</p>
                      <p className="text-2xs text-fg-muted tabular">
                        {ch === "sms" ? (
                          <>
                            <CountUp value={estimate.smsSegments} duration={0.3} /> SMS · {estimate.smsChars} chars
                            {on && smartFallback && <span className="block">{fmtCount(estimate.byChannel.sms)} now + fallback</span>}
                          </>
                        ) : on ? (
                          `${fmtCount(estimate.byChannel[ch])} people`
                        ) : (
                          "Off"
                        )}
                      </p>
                    </div>
                    <Switch checked={on} onCheckedChange={(v) => toggleChannel(ch, v)} aria-label={`Send by ${c.label}`} className="self-end" />
                  </div>
                );
              })}
            </div>
            {errors.channels && <p className="mt-2 text-xs text-danger">{errors.channels}</p>}
            {channels.includes("app") && channels.includes("sms") && (
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-tile bg-success-soft/60 px-3 py-2.5 text-sm text-fg">
              <Settings2 className="h-4 w-4 text-success" aria-hidden />
              <span className="flex-1">SMS fallback if the app message isn't read in {fallback ?? (defaultFallback || 2)} hrs</span>
              <Dropdown
                label="SMS fallback"
                value={fallback === null ? "off" : String(fallback)}
                onSelect={(v) => setFallback(v === "off" ? null : Number(v))}
                items={[
                  ...[...new Set([1, 2, 4, defaultFallback || 2])].sort((x, y) => x - y).map((h) => ({ value: String(h), label: h === defaultFallback ? `Auto (${h} ${h === 1 ? "hour" : "hours"})` : `After ${h} ${h === 1 ? "hour" : "hours"}` })),
                  { value: "off", label: "Off" },
                ]}
                trigger={
                  <Button variant="outline" size="sm" shape="pill">
                    {fallback === null ? "Off" : fallback === defaultFallback ? "Auto" : `${fallback} h`}
                  </Button>
                }
              />
              <span className="basis-full text-xs text-fg-muted">{fallback === null ? "SMS goes to everyone now." : "SMS only reaches parents without the app now, and those who haven't read it in time."}</span>
            </div>
            )}
            {channels.includes("sms") && (
              <p className="mt-2 text-xs text-fg-muted" aria-live="polite">
                {estimate.smsEncoding === "unicode" ? "Nepali / Unicode SMS: 70 characters per part." : "160 characters per part."} {smartFallback ? "Now about" : "About"}{" "}
                <strong className="tabular text-fg">
                  <CountUp value={estimate.credits} format={fmtCount} duration={0.35} />
                </strong>{" "}
                credits for {fmtCount(estimate.byChannel.sms)} SMS{smartFallback ? "; fallbacks are charged only if sent" : ""}.
              </p>
            )}
          </Card>

          <Card title="Language" icon={Globe}>
            <SegmentedControl
              ariaLabel="Language"
              variant="pills"
              size="sm"
              value={lang}
              onChange={(v) => changeLang(v as LanguageMode)}
              options={[
                { value: "en", label: "English" },
                { value: "ne", label: "नेपाली" },
                { value: "per-parent", label: "Both (per parent preference)" },
              ]}
            />
            {lang !== "en" && (
              <div className="mt-3 space-y-2">
                {bodyNe ? (
                  <p className="flex items-center gap-1.5 text-xs text-ai">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden />
                    Translated — please review before sending
                  </p>
                ) : (
                  <Button variant="ai-outline" size="sm" shape="pill" disabled={!body.trim()} onClick={() => runAi("ne", () => aiService.translate(body, "ne"))}>
                    <Sparkles aria-hidden />
                    Translate for Nepali-preferring parents
                  </Button>
                )}
                <Textarea aria-label="Nepali version" lang="ne" value={bodyNe} onChange={(e) => setBodyNe(e.target.value)} rows={3} placeholder="नेपाली संस्करण…" />
              </div>
            )}
          </Card>

          <div className="grid gap-grid md:grid-cols-2">
            <Card title="Preview" icon={Eye}>
              <SegmentedControl ariaLabel="Preview" size="xs" value={preview} onChange={(v) => setPreview(v as typeof preview)} options={[{ value: "app", label: "App" }, { value: "sms", label: "SMS" }, { value: "email", label: "Email" }]} className="mb-3" />
              {preview === "app" && <AppScreen chip={chip} title={title} body={body} attachment={firstAttachment} when="Just now" />}
              {preview === "sms" && (
                <div className="space-y-2">
                  <SmsScreen text={smsText} meta={`${estimate.smsSegments} part${estimate.smsSegments === 1 ? "" : "s"} · ${estimate.smsChars} characters`} />
                  {smsOverride && (
                    <button type="button" onClick={() => setSmsOverride("")} className="mx-auto flex items-center gap-1 text-xs text-fg-muted hover:text-fg">
                      <X className="h-3 w-3" aria-hidden /> Use the full text again
                    </button>
                  )}
                </div>
              )}
              {preview === "email" && <EmailScreen subject={title} body={body} />}
            </Card>

            <Card title="Delivery" icon={Send}>
              <div className="space-y-3">
                <Button shape="pill" size="lg" className="w-full" onClick={() => ask("now")}>
                  Send Now
                </Button>
                <p className="flex items-center gap-2 text-sm font-medium text-fg">
                  <CalendarClock className="h-4 w-4 text-primary" aria-hidden />
                  Schedule
                </p>
                <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-1 2xl:grid-cols-2">
                  <DateInput ref={dateRef} aria-label="Send date" value={date} min={now.slice(0, 10)} onChange={(e) => setDate(e.target.value)} />
                  <TimeSelect aria-label="Send time" value={time} onChange={setTime} from="06:00" to="21:00" step={15} />
                </div>
                {date && (
                  <button type="button" onClick={() => setDate("")} className="inline-flex items-center gap-1 text-xs text-fg-muted hover:text-fg">
                    <X className="h-3 w-3" aria-hidden /> Clear schedule
                  </button>
                )}
                {bestLabel && (
                  <button type="button" onClick={pickBest} className="flex w-full items-start gap-2 rounded-tile bg-ai-light px-3 py-2.5 text-left text-sm text-fg transition-colors duration-fast hover:bg-ai-light/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ai/50">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-ai" aria-hidden />
                    <span>
                      <span className="block font-semibold">Best time: {bestLabel}</span>
                      <span className="block text-xs text-fg-muted">highest read rate ({suggestion.data?.rate}%) · tap to use</span>
                    </span>
                  </button>
                )}
                <p className="flex items-start gap-2 text-xs text-fg-muted">
                  <Moon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                  {quiet ? `Quiet hours ${quiet.range} respected: messages wait until they end.` : "Quiet hours are off: messages go at once."}
                </p>
              </div>
            </Card>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => {
          if (!o) {
            setConfirm(null);
            setDone(null);
          }
        }}
        icon={Send}
        title={done ? (confirm === "schedule" ? "Scheduled" : "Sending…") : confirm === "schedule" ? "Schedule this message?" : "Send now?"}
        description={
          done ? undefined : (
            <>
              {fmtCount(estimate.recipients)} people · {labelOfRules(rules)}
              {confirm === "schedule" && date && ` · ${longDate(date)} at ${clock(`0000-00-00T${time}`)}`}
            </>
          )
        }
        confirmLabel={confirm === "schedule" ? "Schedule" : `Send to ${fmtCount(estimate.recipients)}`}
        loading={compose.isPending}
        confirmDisabled={!!done}
        onConfirm={send}
      >
        <div aria-live="polite">
          {done ? (
            <div className="py-2">
              <SuccessCheck label={confirm === "schedule" ? "In the queue" : "On its way — opening the delivery report"} />
            </div>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {channels.map((ch) => (
                <li key={ch} className="flex items-center justify-between rounded-control bg-surface-muted px-3 py-2">
                  <span>{CHANNEL[ch].label}</span>
                  <span className="tabular font-medium">{fmtCount(estimate.byChannel[ch])}</span>
                </li>
              ))}
              {(channels.includes("sms") || channels.includes("voice")) && (
                <li className="flex items-center justify-between px-3 pt-1 text-fg-muted">
                  <span>SMS credits</span>
                  <span className="tabular font-semibold text-fg">{fmtCount(estimate.credits)}</span>
                </li>
              )}
              {!!estimate.optedOut && <li className="px-3 text-xs text-fg-muted">{fmtCount(estimate.optedOut)} opted out of these channels and are skipped.</li>}
            </ul>
          )}
        </div>
      </ConfirmDialog>
    </CommPage>
  );
}

function ToggleRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2.5 text-sm text-fg">
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
      {label}
    </label>
  );
}
