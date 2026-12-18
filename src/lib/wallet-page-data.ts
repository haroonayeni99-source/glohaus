import "server-only";
import { pageAccount } from "./page-access";
import { withIdentity } from "./db";
import { professionalWalletPage } from "@/modules/finance/wallet-page";
/** Diagnostics contain durations only, never identity, financial values or credentials. */
export async function loadWalletPageData() {
  const started = performance.now();
  const result = await pageAccount("professional");
  const authenticated = performance.now();
  if (!result.account) return { result, finance: null };
  const finance = await withIdentity(result.account.authId, (db) =>
    professionalWalletPage(db, result.account!.professionalId!),
  );
  console.info("Wallet render timing", {
    authenticationMs: Math.round(authenticated - started),
    dataMs: Math.round(performance.now() - authenticated),
  });
  return { result, finance };
}
