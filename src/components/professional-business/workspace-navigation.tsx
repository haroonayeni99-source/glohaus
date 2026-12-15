"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  LayoutDashboard,
  UsersRound,
  WalletCards,
  MoreHorizontal,
  ShieldCheck,
  Share2,
  ListOrdered,
  ChartNoAxesCombined,
  Clock3,
  Scissors,
  Plug,
} from "lucide-react";
const sections = [
  { href: "/professional", label: "Overview", icon: LayoutDashboard },
  { href: "/professional/bookings", label: "Appointments", icon: CalendarDays },
  { href: "/professional/availability", label: "Availability", icon: Clock3 },
  { href: "/professional/clients", label: "Clients", icon: UsersRound },
  {
    href: "/professional/business/protection",
    label: "No-show protection",
    icon: ShieldCheck,
  },
  {
    href: "/professional/business/sharing",
    label: "Booking links",
    icon: Share2,
  },
  {
    href: "/professional/business/waiting",
    label: "Waiting list",
    icon: ListOrdered,
  },
  {
    href: "/professional/business/finance",
    label: "Finances",
    icon: WalletCards,
  },
  {
    href: "/professional/business/analytics",
    label: "Analytics",
    icon: ChartNoAxesCombined,
  },
  { href: "/professional/services", label: "Services", icon: Scissors },
  { href: "/professional/connections", label: "Connections", icon: Plug },
  {
    href: "/professional/tools",
    label: "All business tools",
    icon: MoreHorizontal,
  },
];
export function workspaceDestination(path: string) {
  if (path.startsWith("/professional/business/contacts"))
    return "/professional/clients";
  if (
    path.startsWith("/professional/business/controls") ||
    path.startsWith("/professional/policies")
  )
    return "/professional/business/protection";
  if (
    path.startsWith("/professional/business/settlements") ||
    path.startsWith("/professional/wallet") ||
    path.startsWith("/professional/business/reports")
  )
    return "/professional/business/finance";
  if (path.startsWith("/professional/performance"))
    return "/professional/business/analytics";
  return (
    sections
      .filter((x) => x.href !== "/professional" && path.startsWith(x.href))
      .sort((a, b) => b.href.length - a.href.length)[0]?.href ||
    (path === "/professional" ? path : "/professional/tools")
  );
}
export function WorkspaceNavigation() {
  const path = usePathname() || "/professional",
    current = workspaceDestination(path);
  const mobile = [
    sections[0],
    sections[1],
    sections[3],
    sections[7],
    { ...sections[11], label: "More" },
  ];
  const render = (item: (typeof sections)[number], isMobile = false) => {
    const Icon = item.icon,
      selected =
        isMobile && item.href === "/professional/tools"
          ? !mobile.slice(0, 4).some((x) => x.href === current)
          : item.href === current;
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={selected ? "page" : undefined}
      >
        <Icon size={20} aria-hidden />
        <span>{item.label}</span>
      </Link>
    );
  };
  return (
    <>
      <nav
        className="pro-workspace-sidebar"
        aria-label="Professional business navigation"
      >
        <p className="pro-kicker">YOUR BUSINESS</p>
        {sections.map((x) => render(x))}
        <Link className="pro-workspace-guide" href="/professional/business">
          Six business tools · setup guide
        </Link>
      </nav>
      <nav
        className="pro-workspace-bottom"
        aria-label="Professional mobile navigation"
      >
        {mobile.map((x) => render(x, true))}
      </nav>
    </>
  );
}
