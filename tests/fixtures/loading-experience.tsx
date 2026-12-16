import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  LoadingSkeleton,
  ActionLoading,
} from "../../src/components/loading-system";
import { LoadingDots } from "../../src/components/loading-dots";
function Demo() {
  const [busy, setBusy] = useState(false);
  return (
    <main>
      <header>
        <img className="example-logo-light" src="/images/glohaus-wordmark.png" alt="GLOHAUS" />
        <img className="example-logo-night" src="/images/glohaus-wordmark-night.png" alt="GLOHAUS"/><h1>Shared loading examples</h1>
        <p>
          Controlled component examples, not a live account or acceptance
          result.
        </p>
      </header>
      <button onClick={() => setBusy(true)}>Start example operation</button>{" "}
      <button onClick={() => setBusy(false)}>Complete example operation</button>
      {busy && (
        <span
          className="gh-navigation-flow"
          role="status"
          aria-label="Loading page"
        />
      )}
      <article>
        <h2>Skeleton · Bookings</h2>
        {busy ? <LoadingSkeleton layout="list" /> : <p>Operation complete.</p>}
      </article>
      <article>
        <h2>Flow · Page navigation</h2>
        <p>
          The thin metallic line appears at the top during this pending example.
        </p>
      </article>
      <article>
        <h2>Pulse · Additional content</h2>
        {busy && <LoadingDots />}
      </article>
      <article>
        <h2>Action · Save</h2>
        <button disabled={busy}>
          <ActionLoading busy={busy} matched={busy}>
            {busy ? "Saving…" : "Saved"}
          </ActionLoading>
        </button>
      </article>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Demo />);
