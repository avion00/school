import * as React from "react";
import * as AvatarPrimitive from "@radix-ui/react-avatar";
import { createAvatar } from "@dicebear/core";
import { avataaars } from "@dicebear/collection";

import { cn } from "@/lib/utils";

/* ── shadcn primitives (used by existing pages) ───────────────────────── */

const Avatar = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Root>
>(({ className, ...props }, ref) => (
  <AvatarPrimitive.Root
    ref={ref}
    className={cn("relative flex h-9 w-9 shrink-0 overflow-hidden rounded-full", className)}
    {...props}
  />
));
Avatar.displayName = AvatarPrimitive.Root.displayName;

const AvatarImage = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Image>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Image>
>(({ className, ...props }, ref) => (
  <AvatarPrimitive.Image ref={ref} className={cn("aspect-square h-full w-full object-cover", className)} {...props} />
));
AvatarImage.displayName = AvatarPrimitive.Image.displayName;

const AvatarFallback = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Fallback>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Fallback>
>(({ className, ...props }, ref) => (
  <AvatarPrimitive.Fallback
    ref={ref}
    className={cn(
      "flex h-full w-full items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary",
      className,
    )}
    {...props}
  />
));
AvatarFallback.displayName = AvatarPrimitive.Fallback.displayName;

/* ── PersonAvatar: photo → generated illustration → initials ──────────── */

const illustrationCache = new Map<string, string>();

/** Friendly expressions and hair only: no hats, closed/dizzy eyes or frowns. */
const AVATAR_TRAITS = {
  eyes: ["default", "happy", "wink", "squint"],
  eyebrows: ["default", "defaultNatural", "raisedExcitedNatural"],
  mouth: ["smile", "default", "twinkle"],
  top: [
    "bob", "bun", "curly", "curvy", "frizzle", "longButNotTooLong", "miaWallace", "shaggy", "shortCurly",
    "shortFlat", "shortRound", "shortWaved", "sides", "straight01", "straight02", "straightAndStrand", "theCaesar",
    "theCaesarAndSidePart", "bigHair", "hijab",
  ],
  accessoriesProbability: 15,
  facialHairProbability: 10,
} as const;

/** Locally generated cartoon avatar (DiceBear "avataaars", no network). Cached per seed. */
export function illustrationFor(seed: string): string {
  let uri = illustrationCache.get(seed);
  if (!uri) {
    uri = createAvatar(avataaars, { seed, radius: 50, ...AVATAR_TRAITS } as Parameters<typeof createAvatar<typeof avataaars>>[1]).toDataUri();
    illustrationCache.set(seed, uri);
  }
  return uri;
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  // Skip honorifics so "Mrs. Priya Sharma" → "PS".
  const words = parts.filter((p) => !/^(mr|mrs|ms|dr|prof)\.?$/i.test(p));
  const list = words.length ? words : parts;
  return (list[0][0] + (list[1]?.[0] ?? "")).toUpperCase();
}

const SIZE = {
  xs: "h-6 w-6 text-2xs",
  sm: "h-8 w-8 text-2xs",
  md: "h-9 w-9 text-xs",
  lg: "h-11 w-11 text-sm",
  xl: "h-14 w-14 text-base",
  "2xl": "h-20 w-20 text-lg",
} as const;

export type AvatarSize = keyof typeof SIZE;

export interface PersonAvatarProps {
  name: string;
  /** Real photo. Falls back to the generated illustration, then initials. */
  src?: string | null;
  /** Seed for the generated illustration (defaults to the name). Pass `false` for initials only. */
  seed?: string | false;
  size?: AvatarSize;
  /** Ring around the avatar (for stacks or on colored surfaces). */
  ring?: boolean;
  className?: string;
}

export function PersonAvatar({ name, src, seed, size = "md", ring, className }: PersonAvatarProps) {
  const image = src || (seed === false ? undefined : illustrationFor(seed ?? name));
  return (
    <Avatar className={cn(SIZE[size], "bg-primary-soft", ring && "ring-2 ring-surface", className)}>
      {image && <AvatarImage src={image} alt="" />}
      <AvatarFallback className="text-[length:inherit]">{initialsOf(name)}</AvatarFallback>
      <span className="sr-only">{name}</span>
    </Avatar>
  );
}

export { Avatar, AvatarImage, AvatarFallback };
