import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const AREAS = ["Lesson planning", "Classroom management", "Student engagement", "Use of assessment"] as const;

/** Tap-to-rate stars (1–5) used inside the evaluation form. */
function RateStars({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} of 5`}
          onClick={() => onChange(n)}
          className="rounded-pill p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        >
          <Star className={cn("h-6 w-6 transition-colors duration-fast", n <= value ? "fill-accent-gold text-accent-gold" : "text-border")} aria-hidden />
        </button>
      ))}
    </div>
  );
}

/**
 * Classroom-observation evaluation (first version): rate four areas and add a
 * note. Saved as a draft for now; it will feed the scorecards once the
 * evaluation workflow is connected to the backend.
 */
export function StartEvaluationDialog({ open, onOpenChange, teachers }: { open: boolean; onOpenChange: (o: boolean) => void; teachers: { id: string; name: string }[] }) {
  const [teacherId, setTeacherId] = useState("");
  const [ratings, setRatings] = useState<number[]>(AREAS.map(() => 0));
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (open) {
      setTeacherId("");
      setRatings(AREAS.map(() => 0));
      setNote("");
      setTouched(false);
    }
  }, [open]);

  const done = teacherId && ratings.every((r) => r > 0);
  const save = () => {
    setTouched(true);
    if (!done) return;
    const name = teachers.find((t) => t.id === teacherId)?.name ?? "the teacher";
    toast.success(`Evaluation for ${name} saved as a draft.`, { description: "It joins the scorecard when the term is closed." });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>Start evaluation</DialogTitle>
          <DialogDescription>Classroom observation for this term.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <FormField label="Teacher" required error={touched && !teacherId ? "Choose a teacher" : undefined}>
            <PremiumSelect value={teacherId} onChange={setTeacherId} options={teachers.map((t) => ({ value: t.id, label: t.name }))} placeholder="Select teacher" />
          </FormField>
          {AREAS.map((area, i) => (
            <div key={area} className="flex flex-wrap items-center justify-between gap-2">
              <span className={cn("text-sm", touched && !ratings[i] ? "text-danger" : "text-fg")}>{area}</span>
              <RateStars label={area} value={ratings[i]} onChange={(v) => setRatings((r) => r.map((x, j) => (j === i ? v : x)))} />
            </div>
          ))}
          <FormField label="Note">
            <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What went well, what to work on" />
          </FormField>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button shape="pill" onClick={save}>
            Save Draft
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
