import { TrustControlsView } from "@/components/professional-business/trust-controls-view";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "No-show protection · GLOHAUS PRO",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <TrustControlsView protection />;
}
