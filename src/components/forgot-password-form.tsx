"use client";
import { ActionLoading } from "@/components/loading-system";

import { useState } from "react";
import Link from "@/components/branded-link";
import { createClient } from "@/lib/supabase/client";

const PRODUCTION_HOSTS = new Set(["glohaus.shop", "www.glohaus.shop"]);
const FALLBACK_PRODUCTION_ORIGIN = "https://www.glohaus.shop";

function passwordRecoveryCallbackUrl() {
  const current = new URL(window.location.href);
  const origin = PRODUCTION_HOSTS.has(current.hostname)
    ? current.origin
    : FALLBACK_PRODUCTION_ORIGIN;
  const callbackUrl = new URL("/auth/callback", origin);
  callbackUrl.searchParams.set("next", "/reset-password");
  return callbackUrl.toString();
}

export function ForgotPasswordForm() {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(formData: FormData) {
    if (pending || sent) return;

    setPending(true);
    setMessage(null);
    setError(null);

    const email = String(formData.get("email") || "").trim();
    try {
      const supabase = createClient();
      const result = await supabase.auth.resetPasswordForEmail(email, {
        // Keep password recovery on the exact production origin the browser is
        // already using. This avoids PKCE/cookie problems caused by bouncing
        // between www and apex domains or Vercel aliases.
        redirectTo: passwordRecoveryCallbackUrl(),
      });

      if (result.error) {
        const rateLimited =
          result.error.status === 429 ||
          result.error.message.toLowerCase().includes("rate limit");
        setError(
          rateLimited
            ? "Too many reset emails have been requested. Please wait before trying again."
            : "We couldn’t send a reset email right now. Please try again.",
        );
        return;
      }

      setSent(true);
      setMessage(
        "If an account exists for that email, we’ve sent a password reset link. Use the newest email and check your spam folder if needed.",
      );
    } catch {
      setError(
        "We couldn’t connect to GLOHAUS. Check your connection and try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form action={submit} className="auth-email-form">
      <p className="eyebrow">GLOHAUS</p>
      <h1>Reset your password</h1>
      <p className="auth-email-intro">
        Enter the email address you use for GLOHAUS and we’ll send you a secure
        reset link.
      </p>
      <label>
        Email
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          disabled={sent}
        />
      </label>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      <button className="button full-width" disabled={pending || sent}><ActionLoading busy={Boolean(pending)}>
        {pending ? "Sending…" : sent ? "Reset link sent" : "Send reset link"}
      </ActionLoading></button>
      <p className="auth-switch">
        <Link href="/sign-in">Back to sign in</Link>
      </p>
    </form>
  );
}
