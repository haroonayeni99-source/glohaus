"use client";
import { useEffect, useRef } from "react";
import {
  ArrowLeftRight,
  House,
  Search,
  LayoutDashboard,
  Store,
  UserRound,
  ChevronDown,
} from "lucide-react";
import { LoadingDots } from "@/components/loading-dots";
import Link from "@/components/branded-link";
import "./analytics.css";
export function WorkspaceSwitcher({
  profileHref,
  profilePending = false,
}: {
  profileHref?: string | null;
  profilePending?: boolean;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function close(e: PointerEvent) {
      if (ref.current && !ref.current.contains(e.target as Node))
        ref.current.open = false;
    }
    function key(e: KeyboardEvent) {
      if (e.key === "Escape" && ref.current?.open) {
        ref.current.open = false;
        ref.current.querySelector("summary")?.focus();
      }
    }
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", key);
    };
  }, []);
  return (
    <details ref={ref} className="gh-workspace-switcher">
      <summary aria-label="Switch workspace: Professional Hub">
        <ArrowLeftRight size={17} />
        <span>Professional Hub</span>
        <ChevronDown size={13} />
      </summary>
      <nav
        aria-label="Switch GLOHAUS experience"
        onClick={() => {
          if (ref.current) ref.current.open = false;
        }}
      >
        <Link href="/">
          <House size={18} />
          <span>
            Website Home<small>Main GLOHAUS website</small>
          </span>
        </Link>
        <Link href="/explore">
          <Search size={18} />
          <span>
            Discover Professionals
            <small>Find treatments and book services</small>
          </span>
        </Link>
        <Link href="/shop">
          <Store size={18} />
          <span>
            Marketplace<small>Browse and buy products</small>
          </span>
        </Link>
        <Link href="/professional" aria-current="page">
          <LayoutDashboard size={18} />
          <span>
            Professional Hub<small>Manage your business</small>
          </span>
        </Link>
        <Link href={profileHref || "/professional/profile"}>
          <UserRound size={18} />
          <span>
            My Public Profile
            <small>
              {profilePending ? (
                <LoadingDots />
              ) : profileHref ? (
                "See your customer-facing profile"
              ) : (
                "Manage your public profile"
              )}
            </small>
          </span>
        </Link>
        <Link href="/account">Customer account</Link>
        <Link href="/professional/more">More hub tools</Link>
      </nav>
    </details>
  );
}
