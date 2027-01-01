export function WorkspaceLoadError({
  label,
  retryHref,
  backHref,
  backLabel,
}: {
  label: string;
  retryHref: string;
  backHref: string;
  backLabel: string;
}) {
  return (
    <main id="main" className="standalone-message">
      <div role="alert">
        <h1>{label} could not be loaded</h1>
        <p>
          We couldn’t display your records. Reload to check their current
          status.
        </p>
      </div>
      <nav aria-label="Recovery options">
        <a href={retryHref}>Try again</a>
        {" · "}
        <a href={backHref}>{backLabel}</a>
      </nav>
    </main>
  );
}
