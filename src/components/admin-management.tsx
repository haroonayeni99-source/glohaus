"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { adminPermissions } from "@/modules/admin-permissions/policy";
import type { AdminManagementData } from "@/modules/admin-permissions/management";
function Permissions({ current = [] }: { current?: string[] }) {
  return (
    <fieldset>
      <legend>Individual permissions</legend>
      {adminPermissions.map((p) => (
        <label key={p} style={{ display: "block" }}>
          <input
            type="checkbox"
            name="permissions"
            value={p}
            defaultChecked={current.includes(p)}
          />
          {p.replaceAll(".", " · ")}
        </label>
      ))}
    </fieldset>
  );
}
export function AdminManagement({
  data,
  enabled,
}: {
  data: AdminManagementData;
  enabled: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const router = useRouter();
  async function save(
    e: React.FormEvent<HTMLFormElement>,
    build: (f: FormData) => unknown,
  ) {
    e.preventDefault();
    if (busy || !enabled) return;
    setBusy(true);
    try {
      const r = await fetch("/api/v1/admin/management", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(build(new FormData(e.currentTarget))),
      });
      if (!r.ok) throw Error();
      const result = await r.json();
      setMessage(
        result.id
          ? `Invitation queued for email. Acceptance page: /account/admin-invitations/${result.id}`
          : "Admin access updated.",
      );
      router.refresh();
    } catch {
      setMessage("Change could not be confirmed. Reload before retrying.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p>
        Owner access, bank details, platform finances, legal settings and
        release controls cannot be delegated.
      </p>
      {!enabled && (
        <p role="status">
          Management activation awaits recovery and complete permission coverage
          verification.
        </p>
      )}
      <p role="status">{message}</p>
      <form
        onSubmit={(e) =>
          save(e, (f) => ({
            action: "invite",
            email: String(f.get("email")),
            permissions: f.getAll("permissions"),
          }))
        }
      >
        <fieldset disabled={!enabled || busy}>
          <legend>Invite Admin</legend>
          <label>
            Email
            <input required type="email" name="email" />
          </label>
          <Permissions />
          <button>Invite</button>
        </fieldset>
      </form>
      <h2>Admins</h2>
      {data.admins.map((a) => (
        <form
          key={a.user_id + ":" + a.revision}
          onSubmit={(e) =>
            save(e, (f) => ({
              action: "access",
              id: a.user_id,
              revision: a.revision,
              enabled: f.get("enabled") === "on",
              permissions: f.getAll("permissions"),
            }))
          }
        >
          <fieldset disabled={!enabled || busy}>
            <legend>
              {a.name} · {a.email}
            </legend>
            <label>
              <input
                type="checkbox"
                name="enabled"
                defaultChecked={a.enabled}
              />
              Access enabled
            </label>
            <Permissions current={a.permissions} />
            <button>Save access</button>
          </fieldset>
        </form>
      ))}
      <h2>Invitations</h2>
      {data.invitations.map((i) => (
        <article key={i.id}>
          <p>
            {i.email} ·{" "}
            {i.revoked_at
              ? "Revoked"
              : i.accepted_at
                ? "Accepted"
                : "Awaiting acceptance; expires " +
                  new Date(i.expires_at).toLocaleString("en-GB")}
          </p>
          {!i.accepted_at && !i.revoked_at && (
            <form
              onSubmit={(e) =>
                save(e, () => ({ action: "revokeInvitation", id: i.id }))
              }
            >
              <button disabled={!enabled || busy}>Revoke invitation</button>
            </form>
          )}
        </article>
      ))}
    </>
  );
}
