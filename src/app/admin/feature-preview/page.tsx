import { notFound } from "next/navigation";
import { AccessMessage } from "@/components/access-message";
import { AuthFrame } from "@/components/auth-frame";
import { OwnerVisualPreview } from "@/components/academy/owner-visual-preview";
import { pageAccount } from "@/lib/page-access";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Owner feature preview | GLOHAUS",
  robots: { index: false, follow: false },
};

export default async function OwnerFeaturePreviewPage() {
  const access = await pageAccount("admin", "/admin/feature-preview");
  if (!access.account) {
    return <AuthFrame><AccessMessage code={access.error} /></AuthFrame>;
  }
  if (!access.account.roles.includes("owner")) notFound();
  return <OwnerVisualPreview />;
}
