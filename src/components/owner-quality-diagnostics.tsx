"use client";
import { ActionLoading } from "@/components/loading-system";

import { useEffect, useState } from "react";

type Check = { path: string; ok: boolean; status: number | null; durationMs: number };
type Snapshot = {
  checkedAt: string;
  source: string;
  checks: Check[];
  runningDeployment: { environment: string; commit: string | null; branch: string | null };
  caveat: string;
};

export function OwnerQualityDiagnostics() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function refresh(signal?: AbortSignal) {
    setBusy(true);
    try {
      const response = await fetch("/api/v1/admin/quality-control/health", { cache: "no-store", signal });
      if (!response.ok) throw new Error(response.status === 403 ? "Owner access required." : "Diagnostics are temporarily unavailable.");
      const next = await response.json() as Snapshot;
      if (!signal?.aborted) { setSnapshot(next); setError(""); }
    } catch (cause) {
      if (!signal?.aborted) setError(cause instanceof Error ? cause.message : "Diagnostics unavailable.");
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    const initial = window.setTimeout(() => void refresh(controller.signal), 0);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh(controller.signal);
    }, 300000);
    return () => { controller.abort(); window.clearTimeout(initial); window.clearInterval(interval); };
  }, []);
  return <section aria-label="Automatic public route monitoring" style={{background:"#fff7fb",color:"#382138",padding:20,borderRadius:20,border:"1px solid rgba(213,141,181,.28)"}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",flexWrap:"wrap"}}>
      <div><h2 style={{margin:"0 0 4px"}}>Automatic live-site checks</h2><p style={{margin:0}}>Checks refresh every five minutes while this page is open. The separate scheduled monitor checks public routes every 30 minutes, even when you are logged out.</p></div>
      <button type="button" disabled={busy} onClick={() => void refresh()} style={{borderRadius:10,border:"1px solid #ad6b91",padding:"10px 15px",background:"#f9e7f1",color:"#592440",fontWeight:700}}><ActionLoading busy={Boolean(busy)}>{busy?"Checking…":"Check again"}</ActionLoading></button>
    </div>
    <p style={{fontSize:13,margin:"12px 0"}}><strong>Scheduled checks and alerts:</strong> <a href="https://github.com/haroonayeni99-source/glohaus/actions/workflows/quality-control-monitor.yml" target="_blank" rel="noopener noreferrer" style={{textDecoration:"underline"}}>Monitoring runs</a> · <a href="https://github.com/haroonayeni99-source/glohaus/issues?q=is%3Aissue+%22%5BQuality+Control%5D%22" target="_blank" rel="noopener noreferrer" style={{textDecoration:"underline"}}>Incidents and recovery history</a>. This does not automatically approve a release or test customer payments.</p>
    {error && <p role="alert">{error}</p>}
    {snapshot && <>
      <p style={{fontSize:13}}>Last checked: {new Date(snapshot.checkedAt).toLocaleString("en-GB")} · Running deployment: {snapshot.runningDeployment.environment} · {snapshot.runningDeployment.commit?.slice(0,8) ?? "commit unavailable"}</p>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10}}>
        {snapshot.checks.map(check=><div key={check.path} style={{borderRadius:12,border:"1px solid #d5a6bc",padding:12}}>
          <strong>{check.path}</strong><p style={{margin:"5px 0"}}>{check.ok?"Public document received":"Needs investigation"} · {check.status ?? "No response"}</p><small>{check.durationMs} ms · unauthenticated GET</small>
        </div>)}
      </div>
      <p style={{fontSize:12,marginBottom:0}}>{snapshot.caveat} The running commit identifies this application build, not necessarily the production commit when viewed from a preview.</p>
    </>}
  </section>;
}
