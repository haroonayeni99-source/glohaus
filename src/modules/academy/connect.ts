import "server-only";
import type Stripe from "stripe";
import { AccessError } from "@/modules/accounts/domain";
import { withAccount } from "@/lib/api-account";
import { withPaymentWorker } from "@/modules/payments/worker";
import { academyProcessor } from "./payments";

type Context = {
  trainerId: string;
  accountId: string | null;
  requestedAt: string | null;
};
async function context(reserve: boolean) {
  return withAccount(
    undefined,
    async (db) =>
      (
        await db.query<{ data: Context }>(
          "SELECT beauty.academy_connect_context($1) AS data",
          [reserve],
        )
      ).rows[0].data,
  );
}
function verify(account: Stripe.Account, trainerId: string) {
  if (
    account.country !== "GB" ||
    account.metadata?.glohaus_academy_trainer !== trainerId ||
    account.controller?.stripe_dashboard?.type !== "express" ||
    account.controller?.fees?.payer !== "application" ||
    account.controller?.losses?.payments !== "application"
  )
    throw new AccessError("UNAVAILABLE", 409);
}
async function record(account: Stripe.Account, trainerId: string) {
  verify(account, trainerId);
  await withPaymentWorker((db) =>
    db.query("SELECT beauty.academy_connect_result($1,$2,$3,$4)", [
      trainerId,
      account.id,
      account.capabilities?.transfers === "active",
      account.payouts_enabled,
    ]),
  );
}
export async function trainerConnectStatus() {
  const client = academyProcessor();
  const data = await context(false);
  if (!data.accountId)
    return {
      started: false,
      transfersEnabled: false,
      payoutsEnabled: false,
      due: [] as string[],
    };
  const account = await client.accounts.retrieve(data.accountId);
  await record(account, data.trainerId);
  return {
    started: true,
    transfersEnabled: account.capabilities?.transfers === "active",
    payoutsEnabled: account.payouts_enabled,
    due: [
      ...new Set(
        (account.requirements?.currently_due ?? []).map((s) =>
          s.replace(/person_[^.]+/g, "person").replace(/[._]/g, " "),
        ),
      ),
    ].slice(0, 30),
  };
}
export async function trainerOnboarding(origin: string) {
  const client = academyProcessor();
  const data = await context(true);
  let account: Stripe.Account;
  if (data.accountId) account = await client.accounts.retrieve(data.accountId);
  else {
    // No fresh creation after Stripe's idempotency window. An uncertain response
    // must be reconciled by an operator against metadata before another attempt.
    if (
      !data.requestedAt ||
      Date.parse(data.requestedAt) < Date.now() - 23 * 3600000
    )
      throw new AccessError("UNAVAILABLE", 409);
    account = await client.accounts.create(
      {
        country: "GB",
        controller: {
          fees: { payer: "application" },
          losses: { payments: "application" },
          stripe_dashboard: { type: "express" },
        },
        capabilities: { transfers: { requested: true } },
        settings: { payouts: { schedule: { interval: "manual" } } },
        metadata: { glohaus_academy_trainer: data.trainerId },
      },
      { idempotencyKey: "academy-connect-" + data.trainerId },
    );
  }
  await record(account, data.trainerId);
  const link = await client.accountLinks.create({
    account: account.id,
    type: "account_onboarding",
    return_url: origin + "/academy/train?payments=returned",
    refresh_url: origin + "/academy/train?payments=refresh",
  });
  return { url: link.url };
}
