import { RotateCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";

/** Shown above the teacher form when the class list (and next employee ID) couldn't load. */
export function FormOptionsWarning({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  return (
    <Callout
      tone="warning"
      title="Classes couldn't be loaded"
      actions={
        <Button variant="outline" size="sm" shape="pill" loading={retrying} onClick={onRetry}>
          {!retrying && <RotateCw aria-hidden />}
          Try again
        </Button>
      }
    >
      You can fill in the other steps; class choices appear once they load.
    </Callout>
  );
}
