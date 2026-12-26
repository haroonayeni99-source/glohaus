"use client";
import { usePathname } from "next/navigation";
import Link from "@/components/branded-link";
import { Brand } from "./brand";

export function SiteFooter() {
  const pathname = usePathname();
  if (
    pathname.startsWith("/admin") ||
    (pathname.startsWith("/professional") &&
      pathname !== "/professional-terms") ||
    pathname === "/messages" ||
    pathname === "/maintenance"
  )
    return null;
  return (
    <footer className="glohaus-site-footer" aria-label="Website footer">
      <div className="site-footer-brand">
        <Brand />
        <p>LOOK GOOD • FEEL GOOD • STAND OUT</p>
        <p>
          Beauty. Community. Bookings.
          <br />
          All in one place.
        </p>
      </div>
      <nav aria-label="Explore GLOHAUS">
        <h2>Explore</h2>
        <Link prefetch={false} href="/discover">Get inspired</Link>
        <Link prefetch={false} href="/explore">Find professionals</Link>
        <Link prefetch={false} href="/shop">Marketplace</Link>
        <Link prefetch={false} href="/about">About GLOHAUS</Link>
      </nav>
      <nav aria-label="Help and professionals">
        <h2>Get started</h2>
        <Link prefetch={false} href="/how-it-works">How it works</Link>
        <Link prefetch={false} href="/faq">Help & FAQs</Link>
        <Link prefetch={false} href="/contact">Contact Us</Link>
        <Link prefetch={false} href="/install">Install GLOHAUS</Link>
        <Link prefetch={false} href="/sign-up?intent=professional">Join GLOHAUS PRO</Link>
        <Link prefetch={false} href="/professional-terms">Professional guidelines</Link>
      </nav>
      <nav aria-label="Legal policies">
        <h2>The details</h2>
        <Link prefetch={false} href="/legal">Legal &amp; Privacy Centre</Link>
        <Link prefetch={false} href="/cookies">Cookies</Link>
        <Link prefetch={false} href="/terms">Terms & conditions</Link>
        <Link prefetch={false} href="/privacy">Privacy policy</Link>
        <button
          className="footer-analytics-preferences"
          type="button"
          onClick={() =>
            window.dispatchEvent(new Event("glohaus:analytics-preferences"))
          }
        >
          Analytics preferences
        </button>
        <Link prefetch={false} href="/refunds">Cancellations & refunds</Link>
        <Link prefetch={false} href="/marketplace-terms">Marketplace terms</Link>
      </nav>
      <div className="site-footer-bottom">
        <span>© GLOHAUS</span>
        <span>More than beauty. A community.</span>
      </div>
    </footer>
  );
}
