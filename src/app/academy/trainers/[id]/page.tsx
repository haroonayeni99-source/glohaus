import { AcademyOwnerPage } from "@/components/academy/owner-page";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";
export const metadata = { title: "Academy trainer", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id !== "preview-trainer") notFound();
  return <AcademyOwnerPage section="Trainer" item={id} />;
}
