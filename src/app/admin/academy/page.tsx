import { AcademyOwnerPage } from "@/components/academy/owner-page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Academy management", robots: { index: false, follow: false } };

export default async function Page() {
  return <AcademyOwnerPage section="Academy management" />;
}
