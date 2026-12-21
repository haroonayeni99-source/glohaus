import { AcademyOwnerPage } from "@/components/academy/owner-page";
import { AcademyWorkspace } from "@/components/academy/workspace";
import { AccessMessage } from "@/components/access-message";
import { pageAccount } from "@/lib/page-access";
import { releaseAvailable } from "@/modules/release-control/server";
import { notFound } from "next/navigation";
import { z } from "zod";

export const dynamic = "force-dynamic";
export const metadata = { title: "Academy course", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (["preview-braids", "preview-content"].includes(id))
    return <AcademyOwnerPage section="Course" item={id} />;
  if (!z.string().uuid().safeParse(id).success || !(await releaseAvailable("academy"))) notFound();
  const path = "/academy/courses/" + id;
  const access = await pageAccount(undefined, path);
  if (!access.account) return <AccessMessage code={access.error} returnTo={path} />;
  return <AcademyWorkspace mode="market" courseId={id} />;
}
