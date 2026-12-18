import { renderToStaticMarkup } from "react-dom/server";
import { BusinessReports } from "@/components/professional-business/report-view";
export async function render() {
  return renderToStaticMarkup(
    await BusinessReports({
      searchParams: Promise.resolve({ from: "2026-12-01", to: "2026-12-14" }),
      view: "analytics",
    }),
  );
}
