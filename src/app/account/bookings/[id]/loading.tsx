import { LoadingSkeleton } from "@/components/loading-system";
export default function Loading() {
  return (
    <main id="main" className="catalog-page">
      <LoadingSkeleton layout="list" />
    </main>
  );
}
