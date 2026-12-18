import type { SqlClient } from "@/modules/accounts/repository";
import type {
  WalletOverview,
  PayoutSummary,
  ProfessionalDisputeOverview,
} from "./repository";
import {
  releaseMatureProductProceeds,
  releaseMatureBookingProceeds,
} from "./repository";
import type { ProfessionalAccessState } from "@/modules/professionals/verification";
export type WalletPageData = {
  wallet: WalletOverview;
  payouts: PayoutSummary;
  disputes: ProfessionalDisputeOverview;
  pricing: {
    planName: string;
    monthlyPricePence: number;
    serviceCommissionBasisPoints: number;
    productCommissionBasisPoints: number;
    instantWithdrawalBasisPoints: number;
  };
  access: ProfessionalAccessState;
  hasStripeAccount: boolean;
};
/** Same identity transaction and ordered reconciliation; consolidate independent reads only. */
export async function professionalWalletPage(
  db: SqlClient,
  professionalId: string,
): Promise<WalletPageData> {
  await releaseMatureProductProceeds(db);
  await releaseMatureBookingProceeds(db);
  await db.query("SELECT beauty.recover_my_outstanding_obligation()");
  const result = await db.query<WalletPageData>(
    `
    SELECT beauty.my_wallet_overview() AS wallet,
      beauty.my_payout_summary() AS payouts,
      beauty.my_booking_dispute_overview() AS disputes,
      beauty.my_professional_pricing() AS pricing,
      beauty.professional_access_state($1) AS access,
      EXISTS (SELECT 1 FROM beauty.professional_payment_accounts
        WHERE professional_id=$1 AND stripe_account_id IS NOT NULL AND stripe_account_id <> '') AS "hasStripeAccount"
  `,
    [professionalId],
  );
  const data = result.rows[0];
  if (!data?.wallet || !data.access || !data.pricing || !data.payouts)
    throw new Error("Wallet records unavailable");
  return {
    ...data,
    disputes: data.disputes ?? {
      counts: { open: 0, won: 0, lost: 0 },
      disputes: [],
    },
  };
}
