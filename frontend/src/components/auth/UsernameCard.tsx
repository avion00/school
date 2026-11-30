import { Copy, UserRound } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/** The name someone signs in with, to copy. `note` says who can change it. */
export function UsernameCard({ username, note }: { username: string; note: string }) {
  const copy = () => navigator.clipboard.writeText(username).then(() => toast.success("Username copied."), () => toast.error("Couldn't copy. Select it and copy it yourself."));
  return (
    <Card title="Sign-in" icon={UserRound}>
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-fg">
          Your username: <span className="select-all font-mono font-semibold">{username}</span>
        </p>
        <Button variant="outline" size="sm" shape="pill" onClick={() => void copy()}>
          <Copy aria-hidden /> Copy
        </Button>
      </div>
      <p className="mt-2 text-xs text-fg-muted">{note}</p>
    </Card>
  );
}
