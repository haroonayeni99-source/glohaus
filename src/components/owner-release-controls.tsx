"use client";
import { useEffect, useState } from "react";
import {
  releaseModes,
  type ReleaseMode,
} from "@/modules/release-control/policy";
import { releaseCatalogue } from "@/modules/release-control/catalogue";
type Setting = { feature: string; mode: ReleaseMode; revision: number };
type Invitation = {
  feature: string;
  user_id: string;
  expires_at: string;
  revoked_at: string | null;
};
type Audit = {
  id: number;
  actor_auth_id: string;
  previous: { mode?: string } | null;
  current_value: { mode?: string; user_id?: string };
  feature: string;
  action: string;
  reason: string;
  recorded_at: string;
};
type Overview = {
  settings: Setting[];
  invitations: Invitation[];
  audit: Audit[];
};
export function OwnerReleaseControls({ enabled }: { enabled: boolean }) {
  const [more, setMore] = useState(false);
  async function older() {
    if (!data || busy) return;
    setBusy(true);
    try {
      const res = await fetch(
        "/api/v1/admin/releases/audit?before=" + data.audit.at(-1)?.id,
        { cache: "no-store" },
      );
      if (!res.ok) throw Error();
      const page = await res.json();
      setData({ ...data, audit: [...data.audit, ...page.audit] });
      setMore(page.audit.length === 100);
    } catch {
      setNotice("Earlier audit records could not be loaded.");
    } finally {
      setBusy(false);
    }
  }
  const [data, setData] = useState<Overview | null>(null),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(true);
  const [feature, setFeature] = useState(releaseCatalogue[0].id),
    [mode, setMode] = useState<ReleaseMode>("hidden"),
    [reason, setReason] = useState(""),
    [userId, setUserId] = useState(""),
    [expires, setExpires] = useState("");
  async function load() {
    try {
      const r = await fetch("/api/v1/admin/releases", { cache: "no-store" });
      if (!r.ok) throw Error();
      const result: Overview = await r.json();
      setData(result);
      setMore(result.audit.length === 100);
      setMode(
        result.settings.find((s) => s.feature === feature)?.mode ?? "hidden",
      );
      setNotice("");
      return true;
    } catch {
      setNotice(
        "Release settings unavailable. Existing production restrictions remain in force.",
      );
    }
  }
  useEffect(() => {
    let active = true;
    fetch("/api/v1/admin/releases", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const result = await r.json();
        if (active) {
          setData(result);
          setMore(result.audit.length === 100);
          setMode(
            result.settings.find(
              (s: Setting) => s.feature === releaseCatalogue[0].id,
            )?.mode ?? "hidden",
          );
        }
      })
      .catch(() => {
        if (active)
          setNotice(
            "Release settings unavailable. Existing production restrictions remain in force.",
          );
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, []);
  async function save(invitation = false, revoke = false) {
    if (busy || !enabled || !data) return;
    setBusy(true);
    setNotice("");
    try {
      const current = data?.settings.find((s) => s.feature === feature);
      const payload = invitation
        ? {
            feature,
            userId,
            expiresAt: expires ? new Date(expires).toISOString() : null,
            revoke,
            reason,
          }
        : { feature, mode, revision: current?.revision ?? 0, reason };
      const r = await fetch(
        `/api/v1/admin/releases${invitation ? "/invitations" : ""}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (!r.ok) {
        const d = await r.json();
        throw Error(
          d.error?.code === "REVISION_CONFLICT"
            ? "Settings changed elsewhere. Reload before saving."
            : "Save unavailable. Check release prerequisites and retry.",
        );
      }
      const receipt = await r.json();
      if (
        invitation
          ? receipt?.saved !== true
          : !current || receipt?.revision !== current.revision + 1
      ) {
        throw Error();
      }
      if (!(await load())) {
        setNotice("Saved. Reload to see the updated settings.");
        setData(null);
        return;
      }
      setReason("");
      setUserId("");
      setExpires("");
      setNotice("Saved and recorded in the Owner audit log.");
    } catch (e) {
      // Do not keep editing potentially stale settings or report a save
      // after a network failure, expired session or incomplete confirmation.
      setData(null);
      setNotice(
        e instanceof Error &&
          e.message === "Settings changed elsewhere. Reload before saving."
          ? e.message
          : "Save could not be confirmed. Reload and review settings and audit history before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-label="Release settings">
      <h2>Release settings</h2>
      <p role="status">
        {notice ||
          (!data
            ? "Loading settings…"
            : "Mandatory approval gates remain independent of these settings.")}
      </p>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            if (!(await load())) setData(null);
          } finally {
            setBusy(false);
          }
        }}
      >
        Reload
      </button>
      <fieldset disabled={busy || !data || !enabled}>
        <legend>Feature access</legend>
        <label>
          Feature
          <select
            value={feature}
            onChange={(e) => {
              setFeature(e.target.value);
              setUserId("");
              setExpires("");
              setReason("");
              setMode(
                data?.settings.find((s) => s.feature === e.target.value)
                  ?.mode ?? "hidden",
              );
            }}
          >
            {releaseCatalogue
              .filter((f) => f.id !== "account-obligations")
              .map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
          </select>
        </label>
        <p>
          Stored mode:{" "}
          {data?.settings.find((s) => s.feature === feature)?.mode ??
            "Not configured; existing gates apply"}
        </p>
        <label>
          Requested mode
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as ReleaseMode)}
          >
            {releaseModes.map((m) => (
              <option key={m} value={m}>
                {m === "paused" ? "Temporarily paused" : m.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
        <label>
          Reason
          <textarea
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <button disabled={reason.trim().length < 3} onClick={() => void save()}>
          Save mode
        </button>
        <details>
          <summary>Invitations</summary>
          <p>
            Invite an existing account for up to 90 days. An invitation never
            grants account roles or bypasses approvals.
          </p>
          <label>
            User account ID
            <input value={userId} onChange={(e) => setUserId(e.target.value)} />
          </label>
          <label>
            Expiry (your local time)
            <input
              type="datetime-local"
              value={expires}
              onChange={(e) => setExpires(e.target.value)}
            />
          </label>
          <button
            disabled={!userId || !expires || reason.trim().length < 3}
            onClick={() => void save(true)}
          >
            Grant invitation
          </button>
          <button
            disabled={!userId || reason.trim().length < 3}
            onClick={() => void save(true, true)}
          >
            Revoke invitation
          </button>
          <ul>
            {data?.invitations
              .filter((i) => i.feature === feature)
              .map((i) => (
                <li key={i.user_id}>
                  {i.user_id} —{" "}
                  {i.revoked_at
                    ? "Revoked"
                    : `Until ${new Date(i.expires_at).toLocaleString()}`}
                </li>
              ))}
          </ul>
        </details>
      </fieldset>
      <details>
        <summary>Owner audit log</summary>
        <ul>
          {data?.audit.map((a) => (
            <li key={a.id}>
              {new Date(a.recorded_at).toLocaleString()} — {a.feature}:{" "}
              {a.action} · {a.actor_auth_id} · {a.previous?.mode} →{" "}
              {a.current_value.mode ?? a.current_value.user_id}. {a.reason}
            </li>
          ))}
        </ul>
        {more && (
          <button disabled={busy} onClick={() => void older()}>
            Earlier records
          </button>
        )}
      </details>
    </section>
  );
}
