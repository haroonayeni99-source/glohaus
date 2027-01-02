"use client";
import { AcademyBrowseLink } from "@/components/academy/browse-navigation";
import styles from "./glohaus-header.module.css";
import { AccountControls } from "./account-controls";
import { ThemeToggle } from "./theme-toggle";
import { useRef, useEffect } from "react";

import { useLayoutPublicNavigation } from "./public-navigation-context";

import { useSignedIn, useProfessionalAccount } from "./auth-session";

import Link from "@/components/branded-link";
import { usePathname } from "next/navigation";
import { Bell, CalendarDays, Search, ShoppingBag } from "lucide-react";
import { MobileSiteMenu } from "./mobile-site-menu";
import { Brand } from "./brand";

/** Shared public header for customer, profile and professional pages. */
export function GlohausHeader({
  layoutOwned = false,
  professional = false,
  signedIn: initialSignedIn = false,
}: {
  layoutOwned?: boolean;
  professional?: boolean;
  signedIn?: boolean;
}) {
  const signedIn = useSignedIn(initialSignedIn);
  const professionalAccount = useProfessionalAccount();
  const pathname = usePathname();
  const notificationHref = signedIn
    ? "/notifications"
    : "/sign-in?returnTo=%2Fnotifications";
  const accountHref = signedIn
    ? professionalAccount
      ? "/professional"
      : "/account"
    : professional
      ? "/sign-in?intent=professional&returnTo=/professional"
      : "/sign-in";
  const accountLabel = signedIn
    ? professionalAccount
      ? "Professional Hub"
      : "My account"
    : professional
      ? "Professional sign in"
      : "Sign in";

  const more = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (more.current?.open && !more.current.contains(event.target as Node))
        more.current.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && more.current?.open) {
        more.current.open = false;
        more.current.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  const owned = useLayoutPublicNavigation();
  if (owned && !layoutOwned) return null;
  return (
    <header
      className={`glohaus-header ${!professional ? styles.publicHeader : ""}`}
    >
      <Brand pro={professional} inverse showIcon />
      {!professional ? (
        <nav
          className={`glohaus-main-links ${styles.primaryNavigation}`}
          aria-label="Main navigation"
        >
          <Link prefetch={false} href="/explore" aria-label="Find a Professional">
            Find a Professional
          </Link>
          <Link prefetch={false}
            href="/discover"
            aria-current={pathname === "/discover" ? "page" : undefined}
          >
            Discover
          </Link>
          <Link prefetch={false}
            href="/explore"
            aria-current={pathname === "/explore" ? "page" : undefined}
          >
            <CalendarDays size={16} aria-hidden /> Services
          </Link>
          <Link prefetch={false}
            href="/shop"
            aria-current={pathname === "/shop" ? "page" : undefined}
          >
            <ShoppingBag size={16} aria-hidden /> Products
          </Link>
          <AcademyBrowseLink
            current={
              pathname === "/academy" || pathname.startsWith("/academy/")
            }
          />
          <details ref={more} className={styles.more} data-public-more>
            <summary>More</summary>
            <div
              className={styles.morePanel}
              onClick={(event) => {
                if ((event.target as HTMLElement).closest("a") && more.current)
                  more.current.open = false;
              }}
            >
              <nav aria-label="More links">
                <Link prefetch={false} href="/">Home</Link>
                {signedIn && <Link prefetch={false} href="/account/learning">My Learning</Link>}
                {signedIn && (
                  <Link prefetch={false}
                    href={
                      professionalAccount
                        ? "/messages?view=professional"
                        : "/messages"
                    }
                  >
                    Messages
                  </Link>
                )}
                <Link prefetch={false} href="/share">Share</Link>
                <Link prefetch={false} href="/how-it-works">How It Works</Link>
                {professionalAccount ? (
                  <Link prefetch={false} href="/professional/academy">Academy training</Link>
                ) : !signedIn ? (
                  <Link prefetch={false} href="/professional-preview">For Professionals</Link>
                ) : null}
                <Link prefetch={false} href="/about">About</Link>
                <Link prefetch={false} href="/faq">FAQ</Link>
                <Link prefetch={false} href="/contact">Contact support</Link>
              </nav>
              <ThemeToggle inline />
              {signedIn && <AccountControls />}
            </div>
          </details>
        </nav>
      ) : (
        <p className="glohaus-header-tagline">
          Your Talent. Your Business. Your GLOHAUS.
        </p>
      )}
      <nav className="glohaus-header-actions" aria-label="Account navigation">
        <Link prefetch={false}
          className="glohaus-search-link"
          href="/explore"
          aria-label="Search beauty"
        >
          <Search size={17} aria-hidden />
          <span>Search</span>
        </Link>
        <Link prefetch={false}
          className="glohaus-notification-link"
          href={notificationHref}
          aria-label="Your GLOHAUS notifications"
        >
          <Bell size={19} aria-hidden />
        </Link>
        <Link prefetch={false} className="glohaus-sign-in" href={accountHref}>
          {accountLabel}
        </Link>
        {!signedIn && !professional && (
          <Link prefetch={false} className="glohaus-sign-up" href="/sign-up">
            Sign up
          </Link>
        )}
        {pathname === "/shop" && (
          <Link prefetch={false}
            className="header-shop-cart"
            href={signedIn ? "/cart" : "/sign-in?returnTo=%2Fcart"}
          >
            <ShoppingBag size={18} aria-hidden /> <span>Cart</span>
          </Link>
        )}
        {professional && <MobileSiteMenu signedIn={signedIn} />}
      </nav>
    </header>
  );
}
