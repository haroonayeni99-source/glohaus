import { notFound } from "next/navigation";
import { AcademyWorkspace } from "@/components/academy/workspace";
import { AccessMessage } from "@/components/access-message";
import { pageAccount } from "@/lib/page-access";
export const dynamic = "force-dynamic";
export const metadata = { title: "Training Academy Wallet", robots: { index: false, follow: false } };
export default async function Page() {
  if (process.env.ACADEMY_ENABLED !== "true" || process.env.ACADEMY_APPROVED !== "true") notFound();
  const access = await pageAccount(undefined, "/academy/wallet");
  if (!access.account) return <AccessMessage code={access.error} returnTo="/academy/wallet" />;
  return <AcademyWorkspace mode="wallet" />;
}
