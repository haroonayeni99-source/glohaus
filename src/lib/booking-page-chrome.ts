import "server-only";
import { cache } from "react";
import { z } from "zod";
import { notFound } from "next/navigation";
import { pageAccount } from "./page-access";
import { withIdentity } from "./db";
/** Same ownership predicate as booking details; request-only sharing, never a role guess. */
export const bookingPageChrome = cache(async (id: string) => {
  if (!z.uuid().safeParse(id).success) notFound();
  const result = await pageAccount();
  const professional = result.account?.professionalId
    ? await withIdentity(
        result.account.authId,
        async (db) =>
          (
            await db.query(
              "SELECT id FROM beauty.bookings WHERE id=$1 AND professional_id=$2",
              [id, result.account!.professionalId],
            )
          ).rows.length > 0,
      )
    : false;
  return { result, professional };
});
