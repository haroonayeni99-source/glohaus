import "server-only";
import Link from "@/components/branded-link";
import styles from "./academy.module.css";
import { notFound } from "next/navigation";
import { AccessMessage } from "@/components/access-message";
import { AuthFrame } from "@/components/auth-frame";
import { PublicHeader } from "@/components/public-header";
import { BottomNavigation } from "@/components/bottom-navigation";
import { withIdentity } from "@/lib/db";
import { getIdentity } from "@/lib/identity";
import { AccessError, authorize } from "@/modules/accounts/domain";
import { findAccount } from "@/modules/accounts/repository";
import {
  OwnerVisualPreview,
  type AcademyPreviewSection,
} from "./owner-visual-preview";

export async function AcademyOwnerPage({
  section,
  item,
  query,
  privatePreview = false,
}: {
  section: AcademyPreviewSection;
  item?: string;
  query?: string;
  privatePreview?: boolean;
}) {
  const access = await getIdentity()
    .then((identity) =>
      withIdentity(identity.authId, async (db) => {
        const account = authorize(
          await findAccount(db, identity.authId),
          identity,
        );
        if (!account.roles.includes("owner")) return "hidden";
        authorize(account, identity, "admin");
        return "owner";
      }),
    )
    .catch((error) =>
      error instanceof AccessError && error.code === "MFA_REQUIRED"
        ? "mfa"
        : "hidden",
    );
  const returnTo = privatePreview
    ? "/admin/academy/preview"
    : section === "Release controls"
      ? "/admin/releases"
      : section === "Academy management"
        ? "/admin/academy"
        : section === "Learner dashboard"
          ? "/academy/bookings"
          : section === "Trainer registration"
            ? "/academy/train"
            : section === "Partnerships"
              ? "/academies"
              : section === "Course"
                ? `/academy/courses/${item}`
                : section === "Trainer"
                  ? `/academy/trainers/${item}`
                  : "/academy";
  if (access === "mfa")
    return (
      <AuthFrame>
        <AccessMessage code="MFA_REQUIRED" returnTo={returnTo} />
      </AuthFrame>
    );
  if (access !== "owner") notFound();
  const administrative =
    privatePreview ||
    section === "Release controls" ||
    section === "Academy management";
  return (
    <>
      {!administrative && <PublicHeader signedIn />}
      {administrative && (
        <nav aria-label="Academy administration" className={styles.row}>
          <Link href="/admin">Owner dashboard</Link>
          <Link href="/admin/applications">Applications</Link>
          <Link href="/admin/academy">Academy Management</Link>
          <Link href="/admin/releases">Feature &amp; Release Control</Link>
        </nav>
      )}
      <OwnerVisualPreview
        integrated
        section={section}
        item={item}
        query={query}
      />
      {!administrative && <BottomNavigation signedIn />}
    </>
  );
}
