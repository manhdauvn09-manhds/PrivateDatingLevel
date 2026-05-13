// Centralised navigation list shared by Sidebar + BottomNav.
// `i18nKey` references the `nav.*` namespace in the locale messages.
import { Bell, Home, MessageSquare, User, UserPlus } from "lucide-react";

import type { LucideIcon } from "lucide-react";

export type NavKey = "home" | "matches" | "requests" | "rooms" | "notifications" | "profile";

export interface NavItem {
  href: string;
  i18nKey: NavKey;
  icon: LucideIcon;
  /** When true, the item is rendered in the bottom nav on mobile. */
  mobile?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/home", i18nKey: "home", icon: Home, mobile: true },
  { href: "/requests/incoming", i18nKey: "requests", icon: UserPlus, mobile: true },
  { href: "/rooms", i18nKey: "rooms", icon: MessageSquare, mobile: true },
  { href: "/notifications", i18nKey: "notifications", icon: Bell, mobile: true },
  { href: "/profile", i18nKey: "profile", icon: User, mobile: true },
];
