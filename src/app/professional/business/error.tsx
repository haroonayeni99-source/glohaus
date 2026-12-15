"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main id="main" className="pro-main">
      <h1>Business records are temporarily unavailable</h1>
      <p role="alert">
        We could not load this section. Your saved records have not been
        changed.
      </p>
      <button className="pro-pink-button" onClick={reset}>
        Try again
      </button>
      <p>
        <a href="/professional">Return to your overview</a>
      </p>
    </main>
  );
}
