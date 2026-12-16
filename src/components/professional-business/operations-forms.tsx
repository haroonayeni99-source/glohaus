"use client";
import { ActionLoading } from "@/components/loading-system";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  parseContactsCsv,
  londonSlot,
  type contactSchema,
} from "@/modules/professional-business/operations-domain";
import type { z } from "zod";
async function write(path: string, method: string, body: unknown) {
  const r = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok)
    throw Error(
      r.status === 409
        ? "This request conflicts with an existing record. Refresh and try again."
        : "Could not save. Check the details and try again.",
    );
  return data;
}
export function ContactEntry() {
  const router = useRouter(),
    lock = useRef(false);
  const [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      className="editor-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (lock.current) return;
        lock.current = true;
        setBusy(true);
        const form = e.currentTarget,
          f = new FormData(form);
        try {
          const data = await write(
            "/api/v1/professional/business/contacts",
            "POST",
            {
              lawfulBasisConfirmed: f.get("lawful") === "on",
              contacts: [
                {
                  id: crypto.randomUUID(),
                  name: f.get("name"),
                  email: f.get("email") || "",
                  phone: f.get("phone") || "",
                  note: f.get("note") || "",
                },
              ],
            },
          );
          setNotice(
            `${data.added} contact saved; ${data.skipped} duplicate skipped.`,
          );
          form.reset();
          router.refresh();
        } catch (e) {
          setNotice((e as Error).message);
        } finally {
          lock.current = false;
          setBusy(false);
        }
      }}
    >
      <label>
        Name
        <input name="name" required maxLength={120} />
      </label>
      <label>
        Email
        <input name="email" type="email" maxLength={254} />
      </label>
      <label>
        Phone
        <input name="phone" type="tel" maxLength={40} />
      </label>
      <label>
        Private operational note
        <textarea name="note" maxLength={4000} />
      </label>
      <p>
        Keep health, card and identity documents out of these notes. Adding a
        contact does not create a GLOHAUS account or grant permission for
        marketing.
      </p>
      <label>
        <input name="lawful" type="checkbox" required /> I have a lawful
        business reason to store these details and permission to transfer them
        here.
      </label>
      <button className="button" disabled={busy}><ActionLoading busy={Boolean(busy)}>
        {busy ? "Saving…" : "Add private contact"}
      </ActionLoading></button>
      <p role="status">{notice}</p>
    </form>
  );
}
export function ContactsImport() {
  const router = useRouter(),
    [rows, setRows] = useState<z.infer<typeof contactSchema>[]>([]),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  return (
    <div className="editor-form">
      <p>
        UTF-8 CSV, up to 500 rows and 500 KB. Use name,email,phone,note columns;
        name is required. Duplicate email addresses are skipped without
        overwriting notes. Imports never send invitations or create marketing
        consent.
      </p>
      <a
        download="glohaus-contact-template.csv"
        href={
          "data:text/csv;charset=utf-8," +
          encodeURIComponent("name,email,phone,note\r\n")
        }
      >
        Download empty CSV template
      </a>
      <label>
        Choose contact CSV
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={async (e) => {
            setRows([]);
            setNotice("");
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              if (file.size > 500000)
                throw Error("Use a file smaller than 500 KB.");
              const parsed = parseContactsCsv(await file.text());
              if (!parsed.length || parsed.length > 500)
                throw Error("Choose between 1 and 500 contacts.");
              setRows(parsed);
              setNotice(
                `${parsed.length} valid contacts ready. Nothing has been saved yet.`,
              );
            } catch (e) {
              setNotice((e as Error).message);
            }
          }}
        />
      </label>
      {rows.length > 0 && (
        <p>
          Preview:{" "}
          {rows
            .slice(0, 5)
            .map((r) => r.name)
            .join(", ")}
          {rows.length > 5 ? " …" : ""}
        </p>
      )}
      <label>
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />{" "}
        I have a lawful business reason and permission to transfer these contact
        records.
      </label>
      <button
        className="button"
        disabled={!rows.length || !consent || busy}
        onClick={async () => {
          if (busy) return;
          setBusy(true);
          try {
            const data = await write(
              "/api/v1/professional/business/contacts",
              "POST",
              { contacts: rows, lawfulBasisConfirmed: consent },
            );
            setNotice(
              `${data.added} imported; ${data.skipped} duplicate records skipped.`,
            );
            setRows([]);
            router.refresh();
          } catch (e) {
            setNotice((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      ><ActionLoading busy={Boolean(busy)}>
        Import private contacts
      </ActionLoading></button>
      <p role="status">{notice}</p>
    </div>
  );
}
export function ArchiveContact({ id }: { id: string }) {
  const router = useRouter(),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  return (
    <>
      <button
        className="button small"
        disabled={busy}
        onClick={async () => {
          if (
            busy ||
            !confirm(
              "Archive this private contact? It will be removed from your active directory; no platform account or booking will be deleted.",
            )
          )
            return;
          setBusy(true);
          try {
            await write("/api/v1/professional/business/contacts", "DELETE", {
              id,
            });
            router.refresh();
          } catch (e) {
            setNotice((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      ><ActionLoading busy={Boolean(busy)}>
        Archive contact
      </ActionLoading></button>
      <span role="status">{notice}</span>
    </>
  );
}
export function WaitingSettings({
  mode,
  minutes,
  reservationMinutes=5,
}: {
  mode: string;
  minutes: number;
  reservationMinutes?:number;
}) {
  const [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      className="editor-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        const f = new FormData(e.currentTarget);
        try {
          await write("/api/v1/professional/business/waiting", "PUT", {
            mode: f.get("mode"),
            offerMinutes: Number(f.get("minutes")),
            reservationMinutes:Number(f.get("reservationMinutes")),
          });
          setNotice("Waiting-list settings saved.");
        } catch (e) {
          setNotice((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Offer mode
        <select name="mode" defaultValue={mode}>
          <option value="both">Automatic and manual invitations</option>
          <option value="automatic">Automatic invitations only</option>
          <option value="manual">Manual invitations only</option>
        </select>
      </label>
      <label>
        Invitation validity
        <select name="minutes" defaultValue={minutes}>
          {[15, 30, 60, 120].map((m) => (
            <option key={m} value={m}>
              {m} minutes
            </option>
          ))}
        </select>
      </label>
      <label>Exclusive reservation after a client explicitly claims an offer<select name="reservationMinutes" defaultValue={reservationMinutes}>{[5,10,15].map(m=><option key={m} value={m}>{m} minutes</option>)}</select></label>
      <p>
        Invitation validity controls how long invitations appear. An invitation alone does not reserve a slot or
        extend a checkout payment hold. Clients choose email/push preferences in
        their own notification settings.
      </p>
      <button className="button" disabled={busy}><ActionLoading busy={Boolean(busy)}>
        Save waiting-list settings
      </ActionLoading></button>
      <p role="status">{notice}</p>
    </form>
  );
}
export function ManualWaitingOffer({
  id,
  from,
  until,
}: {
  id: string;
  from: string;
  until: string;
}) {
  const [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      className="editor-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const f = new FormData(e.currentTarget);
        setBusy(true);
        try {
          const at = londonSlot(String(f.get("date")), String(f.get("time")));
          await write("/api/v1/professional/business/waiting", "POST", {
            requestId: id,
            startsAt: at,
          });
          setNotice(
            "Availability invitation queued. This is not an exclusive reservation.",
          );
        } catch (e) {
          setNotice((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Appointment date (London)
        <input name="date" type="date" min={from} max={until} required />
      </label>
      <label>
        Appointment time (London)
        <input name="time" type="time" required />
      </label>
      <p>
        Choose a slot more than 30 minutes ahead. Current working hours, busy
        times, client blocks and request preferences are checked again.
      </p>
      <button className="button" disabled={busy}><ActionLoading busy={Boolean(busy)}>
        Offer this slot
      </ActionLoading></button>
      <p role="status">{notice}</p>
    </form>
  );
}

export function EditContact({
  contact,
}: {
  contact: z.infer<typeof contactSchema> & { version: number };
}) {
  const router = useRouter(),
    lock = useRef(false);
  const [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <details>
      <summary>Edit contact</summary>
      <form
        className="editor-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (lock.current) return;
          lock.current = true;
          setBusy(true);
          const f = new FormData(e.currentTarget);
          try {
            await write("/api/v1/professional/business/contacts", "PUT", {
              id: contact.id,
              version: contact.version,
              name: f.get("name"),
              email: f.get("email") || "",
              phone: f.get("phone") || "",
              note: f.get("note") || "",
            });
            setNotice("Contact saved.");
            router.refresh();
          } catch (e) {
            setNotice((e as Error).message);
          } finally {
            lock.current = false;
            setBusy(false);
          }
        }}
      >
        <label>
          Name
          <input
            name="name"
            defaultValue={contact.name}
            required
            maxLength={120}
          />
        </label>
        <label>
          Email
          <input
            name="email"
            type="email"
            defaultValue={contact.email}
            maxLength={254}
          />
        </label>
        <label>
          Phone
          <input name="phone" defaultValue={contact.phone} maxLength={40} />
        </label>
        <label>
          Private operational note
          <textarea name="note" defaultValue={contact.note} maxLength={4000} />
        </label>
        <button className="button" disabled={busy}><ActionLoading busy={Boolean(busy)}>
          Save contact
        </ActionLoading></button>
        <p role="status">{notice}</p>
      </form>
    </details>
  );
}

export function CloseWaitingRequest({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  return (
    <div>
      <button
        className="button secondary"
        disabled={busy}
        onClick={async () => {
          if (
            busy ||
            !confirm(
              "Close this waiting-list request? Pending offers will no longer be valid. Existing bookings are unaffected.",
            )
          )
            return;
          setBusy(true);
          try {
            await write("/api/v1/professional/business/waiting", "DELETE", {
              id,
            });
            setNotice("Request closed.");
            router.refresh();
          } catch (e) {
            setNotice((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      ><ActionLoading busy={Boolean(busy)}>
        Close waiting-list request
      </ActionLoading></button>
      <p role="status">{notice}</p>
    </div>
  );
}
