import { AcademyOwnerPage } from "@/components/academy/owner-page";

export const dynamic = "force-dynamic";
export const metadata = { title: "GLOHAUS Academy", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  return <AcademyOwnerPage section="Courses" query={typeof q === "string" ? q.slice(0, 80) : undefined} />;
}
