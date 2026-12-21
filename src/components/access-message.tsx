import { safeReturnTo } from "@/lib/return-to";
import Link from "@/components/branded-link";
import { LockKeyhole, ArrowUpRight } from "lucide-react";
import type { AccessError } from "@/modules/accounts/domain";

const messages: Record<
  AccessError["code"],
  { title: string; text: string; href: string; label: string }
> = {
  UNAVAILABLE: {
    title: "We couldn’t load your account right now.",
    text: "Your account records are still protected. Return to your workspace and try again; if the problem continues, the service may be temporarily unavailable.",
    href: "/workspace",
    label: "Try my workspace",
  },
  UNAUTHENTICATED: {
    title: "Your space is just a sign-in away.",
    text: "Sign in to securely access your account.",
    href: "/sign-in",
    label: "Sign in",
  },
  FORBIDDEN: {
    title: "Choose the right GLOHAUS space.",
    text: "You’re signed in, but this account does not have the role required for this workspace. Use My workspace to continue with the account you created.",
    href: "/workspace",
    label: "My workspace",
  },
  ACCOUNT_INACTIVE: {
    title: "Your account is unavailable.",
    text: "Access to this account has been restricted. Your existing records remain protected.",
    href: "/",
    label: "Back to GLOHAUS",
  },
  MFA_REQUIRED: {
    title: "One more layer of security.",
    text: "Owner and admin access requires a verified authenticator-app session within the last 12 hours. If your secure session has expired, complete the authenticator check again to continue.",
    href: "/security",
    label: "Account security",
  },
  ONBOARDING_REQUIRED: {
    title: "Let’s make this your space.",
    text: "Choose how you’ll use GLOHAUS to finish creating your account.",
    href: "/onboarding",
    label: "Set up my account",
  },
  BOOKING_CONFLICT: {
    title: "An appointment needs your attention.",
    text: "These dates overlap an existing appointment or active checkout. Manage your bookings before blocking time off.",
    href: "/professional/bookings",
    label: "View appointments",
  },
  VERIFICATION_REQUIRED: {
    title: "Verify your identity to unlock this feature.",
    text: "You can start using GLOHAUS with limited professional access. Verification unlocks deposits, higher-value services, more booking capacity and protected marketplace features.",
    href: "/professional/profile#verification",
    label: "Verify identity",
  },
  PROFESSIONAL_RESTRICTED: {
    title: "This professional account is currently restricted.",
    text: "New marketplace activity is limited while the account standing or verification status is under review.",
    href: "/professional",
    label: "Professional dashboard",
  },
  INVALID_REQUEST: {
    title: "That didn’t go through.",
    text: "Please return to your account and try again.",
    href: "/workspace",
    label: "My workspace",
  },
};

export function AccessMessage({
  code = "UNAVAILABLE",
  returnTo,
}: {
  code?: AccessError["code"];
  returnTo?: string;
}) {
  const message = messages[code];
  const target = safeReturnTo(returnTo, "");
  const href = code === "MFA_REQUIRED" && target
    ? "/security?" + new URLSearchParams({ returnTo: target })
    : message.href;
  return (
    <section className="access-card" aria-labelledby="access-title">
      <span className="icon-tile">
        <LockKeyhole size={23} aria-hidden />
      </span>
      <p className="eyebrow">ACCOUNT ACCESS</p>
      <h1 id="access-title">{message.title}</h1>
      <p>{message.text}</p>
      <Link className="button" href={href}>
        {message.label}
        <ArrowUpRight size={18} aria-hidden />
      </Link>
    </section>
  );
}
