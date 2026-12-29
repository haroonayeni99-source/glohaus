"use client";
import { TrainingAcademyWallet } from "./wallet";
import { useEffect, useState, type ContextType } from "react";
import Link from "@/components/branded-link";
import { LoadingDots } from "@/components/loading-dots";
import { academyAction } from "@/modules/academy/contract";
import { Workspace, type Overview } from "./shared";
import { Discovery, Teaching } from "./courses";
import { Bookings, Catalogue, Moderation } from "./management";
import styles from "./academy.module.css";

type Props = {
  mode: "owner" | "existing" | "market" | "wallet";
  initialTab?: "Courses" | "Teach";
  enabled?: boolean;
  courseId?: string | null;
  trainerId?: string | null;
  referral?: string | null;
  checkout?: "cancelled" | "returned";
  resolutionEnabled?: boolean;
};
const api = "/api/v1/academy";
async function read(url: string, signal?: AbortSignal): Promise<Overview> {
  const response = await fetch(url, {
    cache: "no-store",
    signal: signal ?? AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error();
  return response.json();
}
export function AcademyWorkspace({
  mode,
  initialTab,
  enabled = true,
  courseId,
  trainerId,
  referral,
  checkout,
  resolutionEnabled = false,
}: Props) {
  const owner = mode === "owner",
    existing = mode === "existing" || mode === "wallet";
  const endpoint = api + (owner ? "?owner=1" : existing ? "?existing=1" : "");
  const [tab, setTab] = useState(
    owner
      ? "Applications"
      : mode === "wallet"
        ? "Wallet"
        : existing || checkout
          ? "Bookings"
          : (initialTab ?? "Courses"),
  );
  const [data, setData] = useState<Overview | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(
    checkout === "cancelled"
      ? "Checkout cancelled. Check the booking before trying again."
      : checkout === "returned"
        ? "Check your payment status below. Processing may take a few minutes."
        : "",
  );
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const abort = new AbortController();
    read(endpoint, AbortSignal.any([abort.signal, AbortSignal.timeout(15000)]))
      .then((result) => {
        if (!abort.signal.aborted) setData(result);
      })
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, [endpoint, enabled]);
  async function reload() {
    setBusy(true);
    try {
      setData(await read(endpoint));
      setFailed(false);
      setMessage("");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  const save: NonNullable<ContextType<typeof Workspace>>["save"] = async (
    input,
  ) => {
    if (busy || failed) return false;
    setBusy(true);
    setMessage("");
    let saved = false;
    try {
      const checkout = input.action === "checkout";
      const settlement = input.action === "refund" || input.action === "payout";
      const url = checkout
        ? "/api/academy/checkout"
        : settlement
          ? "/api/admin/academy/settlements"
          : api;
      if (url === api && !academyAction.safeParse(input).success) {
        setMessage(
          "Check the details and dates. If you used a sharing link, verify that it is complete.",
        );
        return false;
      }
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(checkout ? { bookingId: input.bookingId } : input),
        signal: AbortSignal.timeout(30000),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(
          response.status === 409
            ? "Details have changed or conflict with another record. Refresh and check dates, availability and payment status."
            : response.status === 403
              ? "Your account cannot complete this action. Check your verification and sign in again."
              : response.status === 400
                ? "Check the required details and try again."
                : "This action is unavailable. Refresh before retrying.",
        );
        return false;
      }
      if (checkout) {
        const target = new URL(result.url);
        if (
          target.origin !== "https://checkout.stripe.com" ||
          target.username ||
          target.password
        )
          throw Error();
        window.location.assign(target.href);
        return true;
      }
      saved = true;
      setData(await read(endpoint));
      if (input.action === "book") setTab("Bookings");
      setMessage(
        input.action === "book"
          ? "Place reserved. Complete payment to confirm your booking."
          : "Saved. The latest records are shown below.",
      );
      return true;
    } catch {
      setFailed(true);
      setMessage(
        saved
          ? "Saved, but the records could not be refreshed."
          : "The result could not be confirmed. Check the current status before trying again.",
      );
      return saved;
    } finally {
      setBusy(false);
    }
  };
  const ownUserId = data?.userId;
  const ownTrainer = data?.trainers.find((trainer) => trainer.user_id === ownUserId);
  const teachingLabel = ownTrainer?.status === "verified"
    ? "Manage Courses"
    : ownTrainer && ownTrainer.status !== "rejected"
      ? "Application status"
      : "Become a Trainer";
  const tabs = owner
    ? ["Applications", "Bookings", "Catalogue"]
    : ["Courses", "Bookings", "Teach"];
  return (
    <main
      id="main"
      className={`${styles.shell} ${mode === "market" && tab === "Courses" ? styles.marketShell : ""}`}
    >
      {!(mode === "market" && tab === "Courses") && (
        <header>
          <div className={styles.row}>
            <Link href={owner ? "/admin/releases" : "/"}>
              {owner ? "Owner release controls" : "GLOHAUS"}
            </Link>
            {resolutionEnabled && (
              <Link
                href={owner ? "/admin/resolution-centre" : "/resolution-centre"}
              >
                Resolution Centre
              </Link>
            )}
            {owner && <Link href="/admin/academies">Graduate cohorts</Link>}
            {mode === "market" && data?.partnersEnabled && (
              <Link href="/academies">Academy Partnerships</Link>
            )}
            {mode === "market" && (
              <Link href="/academy/bookings">My Learning</Link>
            )}
          </div>
          <h1>
            {owner
              ? "Academy Management"
              : mode === "wallet"
                ? "Training Academy Wallet"
                : existing
                  ? "My Learning"
                  : "GLOHAUS Academy"}
          </h1>
        </header>
      )}
      {!enabled ? (
        <>
          <p>
            Marketplace access requires approval. You can review the draft
            topics below.
          </p>
          <Catalogue />
        </>
      ) : (
        <>
          {data && !existing && (
            <nav
              className={mode === "market" ? styles.marketTabs : styles.row}
              aria-label="Academy sections"
            >
              {tabs.map((t) => (
                <button
                  key={
                    t === "Courses"
                      ? "Find Courses"
                      : t === "Bookings"
                        ? "My Learning"
                        : t === "Teach"
                          ? teachingLabel
                          : t
                  }
                  aria-pressed={t === tab}
                  disabled={busy}
                  onClick={() => {
                    setTab(t);
                    setMessage("");
                  }}
                >
                  {t === "Courses"
                    ? "Find Courses"
                    : t === "Bookings"
                      ? "My Learning"
                      : t === "Teach"
                        ? teachingLabel
                        : t}
                </button>
              ))}
            </nav>
          )}
          <div className={styles.notice} role="status">
            {message}
            {failed && " Unable to load current records. "}
            {(failed || message) && (
              <button disabled={busy} onClick={reload}>
                Refresh
              </button>
            )}
          </div>
          {!data && !failed && <LoadingDots />}
          {data && !failed && (
            <Workspace.Provider value={{ data, owner, busy, save }}>
              {tab === "Wallet" ? (
                <TrainingAcademyWallet />
              ) : tab === "Bookings" ? (
                <Bookings />
              ) : owner ? (
                tab === "Catalogue" ? (
                  <Catalogue />
                ) : (
                  <Moderation />
                )
              ) : tab === "Teach" ? (
                <Teaching />
              ) : (
                <Discovery
                  courseId={courseId}
                  trainerId={trainerId}
                  referral={referral}
                  courseLinks
                />
              )}
            </Workspace.Provider>
          )}
        </>
      )}
    </main>
  );
}
