import {
  School, CalendarDays, Users, ShieldCheck, Bell, CreditCard,
  CalendarCheck, ClipboardList, Palette, Lock, HardDrive, ScrollText,
  Fingerprint, CircleUserRound, KeyRound, Laptop2,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type SettingsPanel =
  | "my-profile" | "my-security" | "my-sessions"
  | "school" | "academic" | "users" | "roles" | "access"
  | "notifications" | "fees" | "attendance" | "exams"
  | "appearance" | "security" | "backup" | "audit";

interface NavItem {
  id:    SettingsPanel;
  label: string;
  icon:  React.ElementType;
}
interface NavGroup {
  label: string;
  items: NavItem[];
}

const GROUPS: NavGroup[] = [
  {
    label: "My Account",
    items: [
      { id: "my-profile",  label: "My Profile",  icon: CircleUserRound },
      { id: "my-security", label: "My Security",  icon: KeyRound        },
      { id: "my-sessions", label: "My Sessions",  icon: Laptop2         },
    ],
  },
  {
    label: "General",
    items: [
      { id: "school",   label: "School Profile",   icon: School        },
      { id: "academic", label: "Academic Year",     icon: CalendarDays  },
    ],
  },
  {
    label: "Users & Access",
    items: [
      { id: "users",   label: "Users",              icon: Users         },
      { id: "roles",   label: "Roles & Permissions",icon: ShieldCheck   },
      { id: "access",  label: "Access Control",      icon: Fingerprint  },
      { id: "security",label: "Security",            icon: Lock          },
    ],
  },
  {
    label: "Academic Setup",
    items: [
      { id: "attendance", label: "Attendance",     icon: CalendarCheck },
      { id: "exams",      label: "Exam & Grading", icon: ClipboardList },
    ],
  },
  {
    label: "Finance",
    items: [
      { id: "fees", label: "Fee Settings",         icon: CreditCard    },
    ],
  },
  {
    label: "Communication",
    items: [
      { id: "notifications", label: "Notifications", icon: Bell        },
    ],
  },
  {
    label: "System",
    items: [
      { id: "appearance", label: "Appearance",      icon: Palette      },
      { id: "backup",     label: "Backup & Export", icon: HardDrive    },
      { id: "audit",      label: "Audit Logs",      icon: ScrollText   },
    ],
  },
];

interface Props {
  active:   SettingsPanel;
  onChange: (p: SettingsPanel) => void;
  /** Panels this user may not open are left out. */
  allowed?: (p: SettingsPanel) => boolean;
}

export function SettingsSidebar({ active, onChange, allowed = () => true }: Props) {
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => allowed(i.id)) })).filter((g) => g.items.length > 0);
  return (
    <nav className="space-y-5">
      {groups.map(({ label, items }) => (
        <div key={label}>
          <p className="mb-1.5 px-2 text-[0.625rem] font-bold uppercase tracking-widest text-muted-foreground/60">
            {label}
          </p>
          <ul className="space-y-0.5">
            {items.map(({ id, label: itemLabel, icon: Icon }) => {
              const isActive = active === id;
              return (
                <li key={id}>
                  <button
                    onClick={() => onChange(id)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[0.8125rem] font-medium transition-colors text-left",
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {itemLabel}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
