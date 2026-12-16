import { LoadingDots } from "./loading-dots";
export type SkeletonLayout = "cards" | "list" | "finance" | "profile" | "portfolio";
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
        {Array.from({ length: layout === "finance" ? 4 : 6 }, (_, i) => (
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
/** Mount inside the button only while its existing request/transition is pending. */
export function ActionLoading({
  busy,
  children,
}: {
  busy: boolean;
  children?: React.ReactNode;
}) {
  if (!busy) return <>{children}</>;
  return (
    <span className="gh-action-content" aria-busy={busy}>
      {busy && (
        <span aria-hidden="true">
          <LoadingDots />
        </span>
      )}
      {children}
    </span>
  );
}
