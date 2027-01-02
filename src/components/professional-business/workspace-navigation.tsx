"use client";
import Link from "@/components/branded-link";
import { usePathname } from "next/navigation";
import {
  GraduationCap,
  CalendarDays,
  House,
  UsersRound,
  WalletCards,
  MoreHorizontal,
  ChartNoAxesCombined,
  ShoppingBag,
  Images,
  Settings,
  ChevronDown,
} from "lucide-react";
import {
  professionalSections,
  sectionForPath,
} from "@/modules/professional-business/navigation";
export function workspaceDestination(path: string) {
  return sectionForPath(path).href;
}
const icons = [
  House,
  CalendarDays,
  UsersRound,
  CalendarDays,
  Images,
  WalletCards,
  ChartNoAxesCombined,
  Settings,
];
export function WorkspaceNavigation({
  suiteEnabled = true,
  ownerPreview = false,
}: {
  suiteEnabled?: boolean;
  ownerPreview?: boolean;
}) {
  const path = usePathname() || "/professional",
    sections = professionalSections(suiteEnabled, ownerPreview),
    current = sectionForPath(path, suiteEnabled, ownerPreview);
  const mobile = [
    sections[0],
    sections[1],
    sections[2],
    sections[5],
    { label: "More", href: "/professional/more", children: [] },
  ];
  return (
    <>
      <nav
        className="pro-workspace-sidebar"
        aria-label="Professional business navigation"
      >
        {sections.map((s, i) => {
          const Icon = icons[i],
            active =
              path !== "/professional/academy" && s.label === current.label;
          return (
            <div className="pro-nav-group" key={s.label}>
              <Link href={s.href} aria-current={active ? "page" : undefined}>
                <Icon size={19} aria-hidden />
                <span>{s.label}</span>
              </Link>
              {s.children.length > 0 && (
                <details key={`${s.label}-${current.label}`} open={active}>
                  <summary aria-label={`${s.label} submenu`}>
                    <ChevronDown size={16} aria-hidden />
                  </summary>
                  <nav aria-label={`${s.label} tools`}>
                    {s.children.map((c) => (
                      <Link
                        href={c.href}
                        key={c.href}
                        data-current={
                          path === c.href.split(/[?#]/)[0] || undefined
                        }
                      >
                        {c.label === "Products" && <ShoppingBag size={16} aria-hidden />}
                        {c.label}
                      </Link>
                    ))}
                  </nav>
                </details>
              )}
            </div>
          );
        })}
        <div className="pro-nav-group">
          <Link
            href="/professional/academy"
            aria-current={path === "/professional/academy" ? "page" : undefined}
          >
            <GraduationCap size={19} aria-hidden />
            <span>Academy training</span>
          </Link>
        </div>
      </nav>
      <nav
        className="pro-workspace-bottom"
        aria-label="Professional mobile navigation"
      >
        {mobile.map((s, i) => {
          const Icon = [
              House,
              CalendarDays,
              UsersRound,
              WalletCards,
              MoreHorizontal,
            ][i],
            active =
              i === 4
                ? path === "/professional/academy" ||
                  !mobile.slice(0, 4).some((x) => x.label === current.label)
                : path !== "/professional/academy" && s.label === current.label;
          return (
            <Link
              key={s.label}
              href={s.href}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={20} aria-hidden />
              <span>{s.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
