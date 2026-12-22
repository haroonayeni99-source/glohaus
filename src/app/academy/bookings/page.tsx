import { AcademyOwnerPage } from "@/components/academy/owner-page";
import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { AcademyWorkspace } from "@/components/academy/workspace";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Academy bookings",
  robots: { index: false, follow: false },
};

export default async function AcademyBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  if (
    process.env.ACADEMY_ENABLED !== "true" ||
    process.env.ACADEMY_APPROVED !== "true"
  )
    return <AcademyOwnerPage section="Learner dashboard" />;
  const access = await pageAccount(undefined, "/academy/bookings");
  if (!access.account) return <AccessMessage code={access.error} />;
  const { checkout } = await searchParams;
  return (
    <AcademyWorkspace
      resolutionEnabled={process.env.RESOLUTION_CENTRE_ENABLED === "true"}
      mode="existing"
      checkout={
        checkout === "returned" || checkout === "cancelled"
          ? checkout
          : undefined
      }
    />
  );
}
