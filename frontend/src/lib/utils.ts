import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge needs to know the theme's custom scale names; otherwise it
 * reads e.g. `text-kpi` as a text *color* and drops it when merged with
 * `text-fg`. Keep in sync with tailwind.config.js.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["2xs", "body", "title", "kpi", "display"] }],
      rounded: [{ rounded: ["control", "tile", "card", "shell", "pill"] }],
      shadow: [{ shadow: ["card", "card-hover", "pop", "shell", "ai-glow"] }],
      "bg-image": [{ bg: ["shimmer", "hatch", "ai-gradient", "ai-solid", "progress-stripes"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
