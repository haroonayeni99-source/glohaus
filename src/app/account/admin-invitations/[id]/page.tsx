import { z } from "zod";
import { notFound } from "next/navigation";
import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { AcceptAdminInvitation } from "@/components/accept-admin-invitation";
import { adminDelegationReady } from "@/modules/admin-permissions/management";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Admin invitation",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const access = await pageAccount(
    undefined,
    `/account/admin-invitations/${id}`,
  );
  if (!access.account) return <AccessMessage code={access.error} />;
  return (
    <main id="main" className="public-info-page">
      <h1>Admin invitation</h1>
      {adminDelegationReady() ? (
        <AcceptAdminInvitation id={id} />
      ) : (
        <p>Admin invitations are not yet activated.</p>
      )}
    </main>
  );
}
