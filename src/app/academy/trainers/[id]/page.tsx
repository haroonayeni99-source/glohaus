import { notFound } from "next/navigation";
import { z } from "zod";
import { PublicHeader } from "@/components/public-header";
import { BottomNavigation } from "@/components/bottom-navigation";
import { PublicAcademyBrowse } from "@/components/academy/public-browse";
import {
  academyBrowsingAccess,
  publicAcademyCatalogue,
} from "@/modules/academy/public-catalogue";
export const dynamic = "force-dynamic";
export const metadata = { title: "Academy trainer" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (
    !z.uuid().safeParse(id).success ||
    !(await academyBrowsingAccess()).available
  )
    notFound();
  const data = await publicAcademyCatalogue();
  if (!data.trainers.some((t) => t.user_id === id)) notFound();
  return (
    <>
      <PublicHeader />
      <PublicAcademyBrowse data={data} trainerId={id} />
      <BottomNavigation />
    </>
  );
}
