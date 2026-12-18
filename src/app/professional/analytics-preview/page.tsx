import { AnalyticsPage } from "@/components/professional-analytics/page-content";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Owner analytics preview · GLOHAUS PRO",
  robots: { index: false, follow: false },
};
export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  return <AnalyticsPage searchParams={searchParams} ownerPreview />;
}
