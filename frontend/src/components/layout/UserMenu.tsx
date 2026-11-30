import type { ReactNode } from "react";
import { LogOut, Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { PersonAvatar } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTheme, type ThemeMode } from "@/theme";

export interface UserSummary {
  name: string;
  email: string;
  role?: string;
  /** Shown with the role in the account menu. */
  school?: string;
  /** Saved in My Profile; a generated avatar otherwise. */
  photoUrl?: string | null;
}

export interface UserMenuLink {
  to: string;
  label: string;
  icon: LucideIcon;
}

const MODES: { value: ThemeMode; label: string; icon: LucideIcon }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

/**
 * Account dropdown: who's signed in, quick links, light/dark/system, sign out.
 * `children` is the trigger (topbar block, sidebar card or bare avatar).
 */
export function UserMenu({
  user,
  links,
  onLogout,
  side = "bottom",
  align = "end",
  children,
}: {
  user: UserSummary;
  links: UserMenuLink[];
  onLogout: () => void;
  side?: "top" | "bottom" | "right";
  align?: "start" | "end";
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const { mode, setMode, canChange } = useTheme();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent side={side} align={align} sideOffset={10} className="w-64 p-1.5">
        <div className="flex items-center gap-3 px-2 py-2.5">
          <PersonAvatar name={user.name} src={user.photoUrl} size="md" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-fg">{user.name}</p>
            {user.school && <p className="text-xs text-fg-muted">{[user.role, user.school].filter(Boolean).join(" · ")}</p>}
            {user.email && <p className="truncate text-xs text-fg-muted">{user.email}</p>}
          </div>
        </div>
        <DropdownMenuSeparator />
        {links.map(({ to, label, icon: Icon }) => (
          <DropdownMenuItem key={to} onSelect={() => navigate(to)} className="rounded-control py-2">
            <Icon className="text-fg-muted" aria-hidden />
            {label}
          </DropdownMenuItem>
        ))}
        {/* Hidden when the school sets the theme for this role. */}
        {canChange("mode") && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="px-2 pb-1 pt-1.5 text-2xs font-medium uppercase tracking-wider text-fg-muted">
              Appearance
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup value={mode} onValueChange={(v) => setMode(v as ThemeMode)}>
              {MODES.map(({ value, label, icon: Icon }) => (
                <DropdownMenuRadioItem key={value} value={value} className="rounded-control py-2">
                  <Icon className="text-fg-muted" aria-hidden />
                  {label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onLogout} className="rounded-control py-2 text-danger focus:bg-danger-soft focus:text-danger">
          <LogOut aria-hidden />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
