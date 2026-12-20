import { AcademyOwnerPage } from "@/components/academy/owner-page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Academy bookings", robots: { index: false, follow: false } };

export default async function Page() {
  return <AcademyOwnerPage section="Learner dashboard" />;
}
