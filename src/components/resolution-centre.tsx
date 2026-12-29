"use client";
import { ResolutionEvidence } from "./resolution-evidence";
import { useEffect, useState } from "react";
import Link from "@/components/branded-link";
import type {
  ResolutionCase,
  ResolutionPage,
} from "@/modules/resolution-centre/domain";
import styles from "./academy/academy.module.css";
async function readCases(
  owner: boolean,
  last?: ResolutionCase,
  signal?: AbortSignal,
): Promise<ResolutionPage> {
  const query = new URLSearchParams({ owner: owner ? "1" : "0" });
  if (last) {
    query.set("before", last.updated_at);
    query.set("key", last.key);
  }
  const response = await fetch("/api/v1/resolution-centre?" + query, {
    cache: "no-store",
    signal: signal ?? AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error();
  return response.json();
}
export function ResolutionCentre({ owner = false }: { owner?: boolean }) {
  const [items, setItems] = useState<ResolutionCase[]>([]),
    [hasMore, setHasMore] = useState(false),
    [busy, setBusy] = useState(true),
    [error, setError] = useState("");
  const [source, setSource] = useState("");
  async function load(last?: ResolutionCase) {
    setBusy(true);
    setError("");
    try {
      const page = await readCases(owner, last);
      setItems((current) =>
        last
          ? [
              ...current,
              ...page.cases.filter(
                (c) => !current.some((old) => old.key === c.key),
              ),
            ]
          : page.cases,
      );
      setHasMore(page.hasMore);
    } catch {
      setError("Cases could not be loaded. Refresh to try again.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const abort = new AbortController();
    readCases(
      owner,
      undefined,
      AbortSignal.any([abort.signal, AbortSignal.timeout(15000)]),
    )
      .then((page) => {
        if (!abort.signal.aborted) {
          setItems(page.cases);
          setHasMore(page.hasMore);
        }
      })
      .catch(() => {
        if (!abort.signal.aborted)
          setError("Cases could not be loaded. Refresh to try again.");
      })
      .finally(() => {
        if (!abort.signal.aborted) setBusy(false);
      });
    return () => abort.abort();
  }, [owner]);
  return (
    <section>
      <h1>Resolution Centre</h1>
      <p>
        Track service, product and Academy refunds, appeals and payment
        disputes. Open a case to review evidence or continue its available
        actions.
      </p>
      <div className={styles.filters}>
        <label>
          Show loaded cases
          <select value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">All marketplaces</option>
            <option value="service">Services</option>
            <option value="product">Products</option>
            <option value="academy">Academy</option>
          </select>
        </label>
        <button disabled={busy} onClick={() => void load()}>
          Refresh
        </button>
      </div>
      <p role="status">{busy ? "Loading cases…" : error}</p>
      {!busy && !error && !items.length && <p>No cases to show.</p>}
      <div className={styles.grid}>
        {items
          .filter((c) => !source || c.source === source)
          .map((c) => (
            <article key={c.key}>
              <p>
                {c.source} · {c.kind} · {c.status.replaceAll("_", " ")}
              </p>
              <h2>{c.title}</h2>
              <p>{c.reason}</p>
              {c.amount_pence !== null && (
                <p>
                  Recorded amount:{" "}
                  {new Intl.NumberFormat("en-GB", {
                    style: "currency",
                    currency: "GBP",
                  }).format(c.amount_pence / 100)}
                </p>
              )}
              <p>Reference {c.source_id}</p>
              <ResolutionEvidence caseKey={c.key} owner={owner} />
              <Link href={c.href}>Open case records and actions</Link>
            </article>
          ))}
      </div>
      {hasMore && (
        <button disabled={busy} onClick={() => void load(items.at(-1))}>
          Load more cases
        </button>
      )}
      <p>
        A case status and a refund decision do not confirm a bank credit. Check
        the processor result in the original record.
      </p>
    </section>
  );
}
