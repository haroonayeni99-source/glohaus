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
import { Bell, Search, ShoppingBag } from "lucide-react";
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
          <Link href="/explore" aria-label="Find a Professional">
            Find a Professional
          </Link>
          <Link
            href="/discover"
            aria-current={pathname === "/discover" ? "page" : undefined}
          >
            Discover
          </Link>
          <Link
            href="/explore"
            aria-current={pathname === "/explore" ? "page" : undefined}
          >
            Services
          </Link>
          <Link
            href="/shop"
            aria-current={pathname === "/shop" ? "page" : undefined}
          >
            Products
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
                <Link href="/">Home</Link>
                {signedIn && <Link href="/account/learning">My Learning</Link>}
                {signedIn && (
                  <Link
                    href={
                      professionalAccount
                        ? "/messages?view=professional"
                        : "/messages"
                    }
                  >
                    Messages
                  </Link>
                )}
                <Link href="/share">Share</Link>
                <Link href="/how-it-works">How It Works</Link>
                {professionalAccount ? (
                  <Link href="/professional/academy">Academy training</Link>
                ) : !signedIn ? (
                  <Link href="/professional-preview">For Professionals</Link>
                ) : null}
                <Link href="/about">About</Link>
                <Link href="/faq">FAQ</Link>
                <Link href="/contact">Contact support</Link>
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
        <Link
          className="glohaus-search-link"
          href="/explore"
          aria-label="Search beauty"
        >
          <Search size={17} aria-hidden />
          <span>Search</span>
        </Link>
        <Link
          className="glohaus-notification-link"
          href={notificationHref}
          aria-label="Your GLOHAUS notifications"
        >
          <Bell size={19} aria-hidden />
        </Link>
        <Link className="glohaus-sign-in" href={accountHref}>
          {accountLabel}
        </Link>
        {!signedIn && !professional && (
          <Link className="glohaus-sign-up" href="/sign-up">
            Sign up
          </Link>
        )}
        {pathname === "/shop" && (
          <Link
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
