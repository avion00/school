/** Search in the platform console: schools, platform people and console pages. Never school records. */
import { useState } from "react";
import { Building2, FileText, Settings2, UserRound } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ListItem } from "@/components/ui/ListItem";
import { platformSidebar } from "@/config/platformSidebar";
import { searchPlatform } from "@/services/platform/platformSearch";

const ICON = { school: Building2, person: UserRound, page: FileText, setting: Settings2 } as const;

export function PlatformSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const [term, setTerm] = useState("");
  const pages = platformSidebar.flatMap((g) => g.items).filter((i) => i.kind !== "logout");
  const hits = open ? searchPlatform(term, pages) : [];
  const go = (to: string) => {
    onOpenChange(false);
    setTerm("");
    navigate(to);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogTitle>Search the platform</DialogTitle>
        <DialogDescription>Schools, platform staff, console pages and platform settings.</DialogDescription>
        <Input autoFocus aria-label="Search the platform" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="School name, code, a setting such as “password”…" />
        <ul className="max-h-80 space-y-1 overflow-y-auto">
          {hits.map((h) => {
            const Icon = ICON[h.kind];
            return (
              <li key={h.id}>
                <ListItem leading={<Icon aria-hidden className="h-4 w-4 text-fg-muted" />} title={h.title} subtitle={h.subtitle} onClick={() => go(h.to)} />
              </li>
            );
          })}
          {!hits.length && <li className="py-4 text-center text-sm text-fg-muted">Nothing found.</li>}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
