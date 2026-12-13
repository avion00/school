import {
  AlertOctagon,
  Bell,
  BrainCircuit,
  Building,
  DatabaseBackup,
  Flag,
  Gauge,
  Globe2,
  History,
  KeyRound,
  Languages,
  LogIn,
  Mail,
  MessageSquareText,
  Palette,
  Plug,
  Scale,
  ShieldCheck,
  UsersRound,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import type { PlatformSectionId } from "@/lib/settings/platform/schema";

export const PLATFORM_SECTION_ICON: Record<PlatformSectionId, LucideIcon> = {
  general: Palette,
  domains: Globe2,
  defaults: Building,
  languages: Languages,
  security: ShieldCheck,
  "sign-in": LogIn,
  team: UsersRound,
  email: Mail,
  sms: MessageSquareText,
  push: Bell,
  ai: BrainCircuit,
  flags: Flag,
  limits: Gauge,
  data: DatabaseBackup,
  maintenance: Wrench,
  integrations: Plug,
  legal: Scale,
  history: History,
  danger: AlertOctagon,
};

export const KEY_ICON = KeyRound;
