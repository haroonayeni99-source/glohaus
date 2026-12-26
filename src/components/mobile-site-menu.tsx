"use client";
import { AcademyOwnerLink } from "@/components/academy-owner-link";

import { useSignedIn, useProfessionalAccount } from "./auth-session";

import Link from "@/components/branded-link";
import { Menu } from "lucide-react";
import { useEffect, useRef } from "react";
import { ThemeToggle } from "./theme-toggle";
import { AccountControls } from "./account-controls";

const publicLinks = [
  ["Home", "/"],
  ["Find a Professional", "/explore"],
  ["Discover", "/discover"],
  ["Share", "/share"],
  ["Marketplace", "/shop"],
  ["How It Works", "/how-it-works"],
  ["For Professionals", "/professional-preview"],
  ["About", "/about"],
  ["FAQ", "/faq"],
] as const;
const accountLinks = [
  ["My account", "/account"],
  ["Bookings", "/account/bookings"],
  ["Messages", "/messages"],
  ["Wallet & payments", "/wallet"],
  ["Cart", "/cart"],
  ["Notifications", "/notifications"],
  ["Account & security", "/security"],
] as const;
const professionalLinks = [
  ["Professional Hub", "/professional"],
  ["Business Hub", "/professional/performance"],
  ["Academy training", "/professional/academy"],
  ["Services & portfolio", "/professional/services"],
  ["Notifications & Communications", "/professional/settings/notifications"],
  ["Rules & Policies", "/professional/policies"],
  ["Bookings", "/professional/bookings"],
  ["Clients", "/professional/clients"],
  ["Wallet", "/professional/wallet"],
  ["Business tools", "/professional/tools"],
  ["Products", "/professional/products"],
  ["Orders", "/professional/orders"],
  ["Verification", "/professional/profile#verification"],
  ["Messages", "/messages?view=professional"],
  ["Notifications", "/notifications?view=professional"],
  ["Create post", "/professional/posts"],
  ["Customer view", "/account"],
  ["Account & security", "/security"],
] as const;

export function MobileSiteMenu({
  signedIn: initialSignedIn = false,
  professionalWorkspace = false,
  canAccessAdmin = false,
}: {
  signedIn?: boolean;
  professionalWorkspace?: boolean;
  canAccessAdmin?: boolean;
}) {
  const signedIn = useSignedIn(initialSignedIn);
  const professionalAccount = useProfessionalAccount();
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (ref.current?.open && !ref.current.contains(event.target as Node))
        ref.current.open = false;
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && ref.current?.open) {
        ref.current.open = false;
        ref.current.querySelector("summary")?.focus();
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  const protectedHref = (href: string) =>
    signedIn ? href : `/sign-in?returnTo=${encodeURIComponent(href)}`;
  return (
    <details
      ref={ref}
      className={`mobile-site-menu${professionalWorkspace ? " professional-mobile-menu" : ""}`}
    >
      <summary
        aria-label={
          professionalWorkspace ? "Professional menu" : "Website menu"
        }
      >
        <Menu size={20} aria-hidden />
        <span>Menu</span>
      </summary>
      <div
        className="mobile-site-menu-panel"
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("a") && ref.current)
            ref.current.open = false;
        }}
      >
        <nav
          aria-label={
            professionalWorkspace
              ? "Professional menu links"
              : "Website menu links"
          }
        >
          {professionalWorkspace && (
            <>
              <Link href="/">Home</Link>
              {professionalLinks.map(([label, href]) => (
                <Link key={href} href={href}>
                  {label}
                </Link>
              ))}
            </>
          )}
          {(!professionalWorkspace
            ? publicLinks.filter(
                ([, href]) =>
                  ![
                    "/how-it-works",
                    "/professional-preview",
                    "/about",
                    "/faq",
                  ].includes(href),
              )
            : []
          ).map(([label, href]) => (
            <Link
              key={href}
              href={href}
              className={
                !professionalWorkspace && ["/", "/discover"].includes(href)
                  ? "menu-primary-duplicate"
                  : undefined
              }
            >
              {label}
            </Link>
          ))}
          <AcademyOwnerLink />
        </nav>
        {!professionalWorkspace && (
          <nav
            className="mobile-menu-account"
            aria-label="Mobile account links"
          >
            {signedIn && professionalAccount && (
              <Link href="/professional">Professional Hub</Link>
            )}
            {signedIn && <Link href="/account/learning">My Learning</Link>}
            {accountLinks
              .filter(
                ([, href]) =>
                  signedIn ||
                  ![
                    "/account",
                    "/wallet",
                    "/security",
                    "/notifications",
                  ].includes(href),
              )
              .map(([label, href]) => (
                <Link
                  key={href}
                  href={protectedHref(href)}
                  className={
                    ["/account/bookings", "/messages", "/account"].includes(
                      href,
                    )
                      ? "menu-primary-duplicate"
                      : undefined
                  }
                >
                  {label}
                </Link>
              ))}
            {!signedIn && (
              <>
                <Link href="/sign-in">Sign in</Link>
                <Link href="/sign-up">Sign up</Link>
              </>
            )}
          </nav>
        )}
        <details className="mobile-menu-help">
          <summary>Help & GLOHAUS</summary>
          <nav aria-label="Help and information">
            <Link href="/how-it-works">How it works</Link>
            {!signedIn && !professionalWorkspace && (
              <Link href="/professional-preview">For professionals</Link>
            )}
            <Link href="/about">About</Link>
            <Link href="/faq">FAQ</Link>
            <Link href="/contact">Contact support</Link>
          </nav>
        </details>
        <ThemeToggle inline />
        {signedIn && canAccessAdmin && (
          <Link className="mobile-menu-owner" href="/admin">
            Owner/Admin
          </Link>
        )}
        {signedIn && (
          <div className="mobile-menu-signout">
            <AccountControls />
          </div>
        )}
      </div>
    </details>
  );
}
