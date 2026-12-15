import { BusinessReports } from "@/components/professional-business/report-view";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Financial management · GLOHAUS PRO",
  robots: { index: false, follow: false },
};
export default function Page(props: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  return <BusinessReports {...props} view="finance" />;
}
