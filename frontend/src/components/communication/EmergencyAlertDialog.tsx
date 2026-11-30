import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Siren } from "lucide-react";
import { toast } from "sonner";

import { CHANNEL, commPaths, fmtCount } from "@/components/communication/meta";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Textarea } from "@/components/ui/textarea";
import { useEmergencyAlert, useSendEstimate } from "@/hooks/communication/useCommunication";
import type { AudienceRule, Channel } from "@/types/communication";
import { smsSignature } from "@/services/branding";
import { useSchoolSetting } from "@/hooks/settings/useSettings";

const AUDIENCES: { value: string; label: string; rules: AudienceRule[] }[] = [
  { value: "parents-teachers", label: "Parents & teachers", rules: [{ kind: "role", role: "parents" }, { kind: "role", role: "teachers" }] },
  { value: "parents", label: "All parents", rules: [{ kind: "role", role: "parents" }] },
  { value: "everyone", label: "Everyone", rules: [{ kind: "role", role: "parents" }, { kind: "role", role: "teachers" }, { kind: "role", role: "students" }] },
];

const defaultMessage = () => `Due to heavy rain, school will remain closed tomorrow. Stay safe. ${smsSignature()}`;

/**
 * Emergency alert: every channel (voice included), bypasses quiet hours.
 * Danger style with a typed "SEND" confirmation.
 */
export function EmergencyAlertDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const breaksQuiet = useSchoolSetting("messaging.emergencyOverride");
  const [audience, setAudience] = useState(AUDIENCES[0].value);
  const [title, setTitle] = useState("School closed tomorrow");
  const [message, setMessage] = useState(defaultMessage);
  const [channels, setChannels] = useState<Channel[]>(["sms", "voice", "app"]);
  const rules = AUDIENCES.find((a) => a.value === audience)?.rules ?? AUDIENCES[0].rules;
  const estimate = useSendEstimate(rules, channels, message);
  const send = useEmergencyAlert();

  const toggle = (ch: Channel, on: boolean) => setChannels((c) => (on ? [...new Set([...c, ch])] : c.filter((x) => x !== ch)));
  const valid = title.trim() && message.trim() && channels.length > 0;

  const confirm = () =>
    send.mutate(
      { rules, title: title.trim(), message: message.trim(), channels },
      {
        onSuccess: (r) => {
          onOpenChange(false);
          toast.success(`Emergency alert sent to ${fmtCount(r.recipients)} people.`, {
            description: "Quiet hours were bypassed. Voice calls are going out now.",
            action: { label: "View report", onClick: () => navigate(commPaths.campaigns(r.messageId)) },
          });
        },
      },
    );

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      variant="danger"
      icon={Siren}
      title="Send emergency alert"
      description="Goes out immediately on every channel you pick, including at night. Use it only for real emergencies."
      confirmLabel={`Send to ${fmtCount(estimate.recipients)} people`}
      confirmText="SEND"
      confirmDisabled={!valid}
      loading={send.isPending}
      onConfirm={confirm}
    >
      <div className="space-y-3">
        <FormField label="Who">
          <SegmentedControl ariaLabel="Who gets the alert" semantics="radio" size="sm" variant="pills" value={audience} onChange={setAudience} options={AUDIENCES.map((a) => ({ value: a.value, label: a.label }))} />
        </FormField>
        <FormField label="Title" required>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
        </FormField>
        <FormField label="Message" required hint={`${estimate.smsChars} characters · ${estimate.smsSegments} SMS part${estimate.smsSegments === 1 ? "" : "s"}`}>
          <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} />
        </FormField>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-fg">Channels</legend>
          <div className="flex flex-wrap gap-3">
            {(["sms", "voice", "app", "email"] as Channel[]).map((ch) => (
              <label key={ch} className="flex items-center gap-2 text-sm text-fg">
                <Checkbox checked={channels.includes(ch)} onCheckedChange={(v) => toggle(ch, v === true)} />
                {CHANNEL[ch].label}
                <span className="text-xs text-fg-muted tabular">({fmtCount(estimate.byChannel[ch])})</span>
              </label>
            ))}
          </div>
        </fieldset>
        <p className="rounded-control bg-danger-soft px-3 py-2 text-xs text-danger" role="note">
          {breaksQuiet ? "Quiet hours are bypassed" : "Quiet hours apply (Settings › Messaging)"} · {fmtCount(estimate.credits)} SMS credits · a pinned emergency notice is posted too.
        </p>
      </div>
    </ConfirmDialog>
  );
}
