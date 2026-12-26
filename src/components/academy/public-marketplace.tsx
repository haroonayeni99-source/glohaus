"use client";
import { useEffect, useState } from "react";
import Link from "@/components/branded-link";
import { Discovery } from "./courses";
import { Workspace, type Overview } from "./shared";
import { LoadingDots } from "@/components/loading-dots";
import styles from "./academy.module.css";

export function PublicAcademyMarketplace({
  courseId,
  trainerId,
}: {
  courseId?: string;
  trainerId?: string;
}) {
  const [data, setData] = useState<Overview | null>(null),
    [failed, setFailed] = useState(false),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/v1/academy?public=1", {
      cache: "no-store",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const result = await response.json();
        if (!controller.signal.aborted) {
          setData(result);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [attempt]);
  const missing =
    data &&
    ((courseId && !data.courses.some((c) => c.id === courseId)) ||
      (trainerId && !data.trainers.some((t) => t.user_id === trainerId)));
  return (
    <main id="main" className={`${styles.shell} ${styles.marketShell}`}>
      <nav className={styles.marketTabs} aria-label="Academy sections">
        <Link
          className={styles.destination}
          href="/academy"
          aria-current={!courseId && !trainerId ? "page" : undefined}
        >
          Find Courses
        </Link>
        <Link className={styles.destination} href="/academy/bookings">
          My Learning
        </Link>
        <Link className={styles.destination} href="/academy/train">
          Become a Trainer
        </Link>
        {data?.partnersEnabled && (
          <Link className={styles.destination} href="/academies">
            Academy Partnerships
          </Link>
        )}
      </nav>
      {failed ? (
        <div className={styles.emptyState} role="status">
          <h1>Courses are temporarily unavailable</h1>
          <p>Please try again.</p>
          <button
            onClick={() => {
              setFailed(false);
              setAttempt(attempt + 1);
            }}
          >
            Retry
          </button>
        </div>
      ) : !data ? (
        <LoadingDots />
      ) : missing ? (
        <div className={styles.emptyState}>
          <h1>This Academy listing is unavailable</h1>
          <Link href="/academy">Find courses</Link>
        </div>
      ) : (
        <Workspace.Provider
          value={{ data, owner: false, busy: false, save: async () => false }}
        >
          <Discovery courseId={courseId} trainerId={trainerId} courseLinks />
        </Workspace.Provider>
      )}
    </main>
  );
}
