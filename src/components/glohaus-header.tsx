"use client";
import styles from "./glohaus-header.module.css";
import { AcademyOwnerLink } from "@/components/academy-owner-link";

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
  const academy = pathname === "/academy" || pathname.startsWith("/academy/");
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

  const owned = useLayoutPublicNavigation();
  if (owned && !layoutOwned) return null;
  return (
    <header className="glohaus-header">
      <Brand pro={professional} inverse showIcon />
      {!professional ? (
        <nav
          className={`glohaus-main-links ${academy ? styles.academyNavigation : ""}`}
          aria-label="Main navigation"
        >
          {academy ? (
            <>
              <Link href="/discover">Discover</Link>
              <Link href="/explore">Services</Link>
              <Link href="/shop">Products</Link>
              <AcademyOwnerLink current />
            </>
          ) : (
            <>
              <Link href="/">Home</Link>
              <Link href="/explore">Services</Link>
              <Link href="/discover">Discover</Link>
              <Link href="/share">Share</Link>
              <Link href="/how-it-works">How It Works</Link>
              <Link href="/professional-preview">For Professionals</Link>
              <Link href="/shop">Products</Link>
              <AcademyOwnerLink />
              <Link href="/about">About</Link>
              <Link href="/faq">FAQ</Link>
            </>
          )}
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
        <MobileSiteMenu signedIn={signedIn} />
      </nav>
    </header>
  );
}
