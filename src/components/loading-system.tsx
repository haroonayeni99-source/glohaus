export type SkeletonLayout =
  "cards" | "list" | "finance" | "profile" | "portfolio" | "services";
/** Render only inside an actual Suspense/loading boundary; contains no guessed records. */
export function LoadingSkeleton({
  layout = "cards",
}: {
  layout?: SkeletonLayout;
}) {
  return (
    <div
      className={`gh-skeleton gh-skeleton--${layout}`}
      role="status"
      aria-label="Loading content"
      aria-busy="true"
      data-glohaus-route-pending
    >
      <div className="gh-skeleton-heading" aria-hidden="true" />
      <div className="gh-skeleton-grid" aria-hidden="true">
        {Array.from({ length: layout === "finance" ? 7 : layout === "services" ? 2 : layout === "list" ? 3 : 6 }, (_, i) => (
          <div className="gh-skeleton-item" key={i}>
            <span />
            <span />
            <span />
          </div>
        ))}
      </div>
    </div>
  );
}
export { ActionLoading } from "./action-loading";
