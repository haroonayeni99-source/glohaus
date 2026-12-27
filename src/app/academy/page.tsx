import { emptyPublicAcademy } from "@/modules/academy/public-projection";
import { notFound } from "next/navigation";
import { PublicHeader } from "@/components/public-header";
import { BottomNavigation } from "@/components/bottom-navigation";
import { PublicAcademyBrowse } from "@/components/academy/public-browse";
import {
  academyBrowsingAccess,
  publicAcademyCatalogue,
} from "@/modules/academy/public-catalogue";
export const dynamic = "force-dynamic";
export const metadata = { title: "Academy · Find Courses" };
export default async function AcademyPage() {
  const access = await academyBrowsingAccess();
  if (!access.visible) notFound();
  const data = access.available
    ? await publicAcademyCatalogue().catch(() => ({
        ...emptyPublicAcademy(),
        catalogueUnavailable: true,
      }))
    : null;
  return (
    <>
      <PublicHeader />
      {data ? (
        <PublicAcademyBrowse data={data} />
      ) : (
        <main id="main" className="public-info-page">
          <h1>
            {access.reason === "coming_soon"
              ? "Academy is coming soon"
              : access.reason === "paused"
                ? "Academy is temporarily paused"
                : "Courses are temporarily unavailable"}
          </h1>
          <p>Please check back shortly.</p>
        </main>
      )}
      <BottomNavigation />
    </>
  );
}
