import "server-only";
import type { Resend } from "resend";
import { withPaymentWorker } from "@/modules/payments/worker";
import { adminDelegationReady } from "./management";
export async function deliverAdminInvitations(resend: Resend, from: string) {
  if (!adminDelegationReady()) return { processed: 0, accepted: 0 };
  const jobs = await withPaymentWorker(
    async (db) =>
      (
        await db.query<{
          id: string;
          invitation_id: string;
          email: string;
          lease: string;
        }>("SELECT * FROM beauty.claim_admin_invitation_mail()")
      ).rows,
  );
  let accepted = 0;
  for (const j of jobs) {
    let provider: string | null = null;
    try {
      const result = await resend.emails.send(
        {
          from,
          to: j.email,
          subject: "Your GLOHAUS Admin invitation",
          text: `The GLOHAUS Owner has invited this account to become an Admin with selected permissions. Sign in using this email and complete multi-factor authentication to accept:\nhttps://www.glohaus.shop/account/admin-invitations/${j.invitation_id}\n\nThis invitation expires after seven days. The link alone does not grant access.`,
        },
        { idempotencyKey: `glohaus-admin-invitation-${j.id}` },
      );
      if (!result.error && result.data?.id) provider = result.data.id;
    } catch {
      /* Durable retry. Never log addresses or provider payloads. */
    }
    await withPaymentWorker((db) =>
      db.query("SELECT beauty.finish_admin_invitation_mail($1,$2,$3)", [
        j.id,
        j.lease,
        provider,
      ]),
    );
    if (provider) accepted++;
  }
  return { processed: jobs.length, accepted };
}
