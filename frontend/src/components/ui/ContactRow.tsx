import { Mail, Phone } from "lucide-react";

import { PersonAvatar } from "@/components/ui/avatar";
import { IconButton } from "@/components/ui/icon-button";
import { ListItem } from "@/components/ui/ListItem";
import { StatusChip } from "@/components/ui/StatusChip";

/**
 * Person with a relation chip and quick call / message buttons
 * (parents & guardians, emergency contacts, staff contacts).
 */
export function ContactRow({
  name,
  relation,
  detail,
  phone,
  photoUrl,
  onMessage,
}: {
  name: string;
  relation?: string;
  /** Second line, e.g. "Businessman · +977 9841000001". */
  detail?: string;
  phone?: string;
  photoUrl?: string | null;
  onMessage?: () => void;
}) {
  return (
    <ListItem
      divided
      leading={<PersonAvatar name={name} src={photoUrl} size="lg" />}
      title={
        <span className="flex items-center gap-2">
          <span className="truncate">{name}</span>
          {relation && <StatusChip tone="brand">{relation}</StatusChip>}
        </span>
      }
      subtitle={detail}
      trailing={
        <>
          {phone && (
            <a
              href={`tel:${phone.replace(/\s+/g, "")}`}
              aria-label={`Call ${name}`}
              className="flex h-10 w-10 items-center justify-center rounded-pill border border-border bg-surface text-fg transition-colors duration-fast hover:border-primary/40 hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            >
              <Phone className="h-[1.125rem] w-[1.125rem]" aria-hidden />
            </a>
          )}
          {onMessage && <IconButton icon={Mail} label={`Message ${name}`} variant="outline" onClick={onMessage} />}
        </>
      }
    />
  );
}
