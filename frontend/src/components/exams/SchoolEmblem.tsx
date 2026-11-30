import { BookOpen, Sunrise } from "lucide-react";

import { useSchoolSetting } from "@/hooks/settings/useSettings";
import { cn } from "@/lib/utils";

/**
 * The school's mark on documents (question papers, report cards, receipts):
 * the uploaded logo, else a sun over an open book.
 */
export function SchoolEmblem({ className, src }: { className?: string; /** A logo to show instead of the saved one (previews). */ src?: string | null }) {
  const saved = useSchoolSetting("school.logo");
  const logo = src === undefined ? saved : src;
  if (logo) return <img src={logo} alt="" className={cn("w-16 shrink-0 object-contain", className)} />;
  return (
    <span aria-hidden className={cn("flex w-16 shrink-0 flex-col items-center leading-none", className)}>
      <Sunrise className="-mb-2 h-auto w-3/4 text-accent-gold" strokeWidth={1.75} />
      <BookOpen className="h-auto w-full text-info" strokeWidth={1.5} />
    </span>
  );
}
