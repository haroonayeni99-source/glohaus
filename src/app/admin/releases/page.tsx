import { AcademyOwnerPage } from "@/components/academy/owner-page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Feature & Release Control", robots: { index: false, follow: false } };

export default async function Page() {
  return <AcademyOwnerPage section="Release controls" />;
}
