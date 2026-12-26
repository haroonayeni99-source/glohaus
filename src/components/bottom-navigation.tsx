"use client";
import { useLayoutPublicNavigation } from "./public-navigation-context";

import { useSignedIn } from "./auth-session";

import Link from "@/components/branded-link";
import {
  CalendarDays,
  Compass,
  Home,
  MessageSquare,
  UserRound,
} from "lucide-react";

// Persistent navigation links are visible throughout the entire session.
// Don't prefetch private redirects or queue background route requests offline.
const items = [
  { id: "home", href: "/", label: "Home", icon: Home },
  { id: "discover", href: "/discover", label: "Discover", icon: Compass },
  { id: "bookings", href: "/account/bookings", label: "Bookings", icon: CalendarDays },
  { id: "messages", href: "/messages", label: "Messages", icon: MessageSquare },
  { id: "profile", href: "/workspace", label: "Profile", icon: UserRound },
] as const;

type ActiveItem =
  | (typeof items)[number]["id"]
  | "search"
  | "shop";

const privateItems = new Set(["bookings", "messages", "profile"]);

export function BottomNavigation({
  layoutOwned = false,
  active,
  signedIn: initialSignedIn = false,
}: {
  layoutOwned?: boolean;
  active?: ActiveItem;
  signedIn?: boolean;
}) {
  const signedIn = useSignedIn(initialSignedIn);
  const owned = useLayoutPublicNavigation();
  if (owned && !layoutOwned) return null;
  return (
    <nav className="glohaus-bottom-nav" aria-label="Mobile navigation">
      {items.map((item) => {
        const Icon = item.icon;
        const href =
          !signedIn && privateItems.has(item.id)
            ? `/sign-in?returnTo=${encodeURIComponent(item.href)}`
            : item.href;
        return (
          <Link prefetch={false}
            key={item.id}
            href={href}
            aria-current={active === item.id ? "page" : undefined}
          >
            <Icon size={20} aria-hidden />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
