import { TrustControlsView } from "@/components/professional-business/trust-controls-view";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Trusted-client controls · GLOHAUS PRO",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <TrustControlsView />;
}
