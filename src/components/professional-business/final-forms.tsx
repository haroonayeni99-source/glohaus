"use client";
import { ActionLoading } from "@/components/loading-system";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { londonDay } from "@/modules/professional-business/domain";
async function save(path: string, method: string, body: unknown) {
  const r = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok && data?.error?.code === "SETTLEMENT_REQUIRES_REVIEW")
    throw Error(
      "Check the received date and amount against the current balance. Refunds or disputes need reconciliation; an actual receipt can be recorded as unallocated.",
    );
  if (!r.ok && data?.error?.code === "ACTIVE_RESERVATION_EXISTS")
    throw Error(
      "Release your current temporary reservation before claiming another appointment.",
    );
  if (!r.ok)
    throw Error(
      r.status === 409
        ? "The record or slot changed. Refresh and check the current balance or availability."
        : "Could not save. Check the details and try again.",
    );
  return data;
}
export function TrustSettings({
  enabled,
  minimum,
  maximum,
}: {
  enabled: boolean;
  minimum: number;
  maximum: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  return (
    <form
      className="editor-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        const f = new FormData(e.currentTarget);
        try {
          await save("/api/v1/professional/business/controls", "PUT", {
            enabled: f.get("enabled") === "on",
            minimumCompleted: Number(f.get("minimum")),
            maximumPricePence: Math.round(Number(f.get("maximum")) * 100),
          });
          setNotice("Trust controls saved. Existing bookings are unchanged.");
          router.refresh();
        } catch (e) {
          setNotice((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        <input name="enabled" type="checkbox" defaultChecked={enabled} /> Allow
        eligible trusted clients to receive a discretionary deposit exemption
      </label>
      <label>
        Minimum paid completed visits
        <input
          type="number"
          name="minimum"
          min={1}
          max={100}
          required
          defaultValue={minimum}
        />
      </label>
      <label>
        Maximum eligible service value (£)
        <input
          name="maximum"
          type="number"
          min="0.01"
          max="10000"
          step="0.01"
          required
          defaultValue={(maximum / 100).toFixed(2)}
        />
      </label>
      <button className="button" disabled={busy}><ActionLoading busy={Boolean(busy)}>
        Save trust controls
      </ActionLoading></button>
      <p role="status">{notice}</p>
    </form>
  );
}
export function TrustedClient({
  id,
  enabled,
}: {
  id: string;
  enabled: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  return (
    <form
      className="editor-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        const f = new FormData(e.currentTarget);
        try {
          await save("/api/v1/professional/business/controls", "POST", {
            customerId: id,
            enabled: f.get("enabled") === "on",
            validDays: Number(f.get("days")),
          });
          setNotice(
            "Client trust preference saved. Eligibility is checked again at booking.",
          );
          router.refresh();
        } catch (e) {
          setNotice((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        <input type="checkbox" name="enabled" defaultChecked={enabled} /> Mark
        this client as trusted
      </label>
      <label>
        Trust expires after
        <select name="days" defaultValue="90">
          {[30, 90, 180, 365].map((d) => (
            <option value={d} key={d}>
              {d} days
            </option>
          ))}
        </select>
      </label>
      <button className="button small" disabled={busy}><ActionLoading busy={Boolean(busy)}>
        Save client preference
      </ActionLoading></button>
      <p role="status">{notice}</p>
    </form>
  );
}
export function RecordPayment({
  bookingId,
  maximum,
  contacts = [],
  defaultContactId,
}: {
  contacts?: { id: string; name: string }[];
  defaultContactId?: string;
  bookingId: string | null;
  maximum: number | null;
}) {
  const router = useRouter(),
    key = useRef<string | null>(null),
    lock = useRef(false);
  const [allocate, setAllocate] = useState(maximum !== null && maximum > 0);
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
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
        key.current ??= crypto.randomUUID();
        try {
          const common = {
            id: key.current,
            amountPence: Math.round(Number(f.get("amount")) * 100),
            method: f.get("method"),
            receivedOn: f.get("received"),
            note: f.get("note") || "",
            receivedConfirmed: f.get("confirmed") === "on",
          };
          await save(
            "/api/v1/professional/business/settlements" +
              (bookingId ? "" : "/external"),
            "POST",
            bookingId
              ? { ...common, bookingId, applyToBalance: allocate }
              : {
                  ...common,
                  description: f.get("description"),
                  contactId: f.get("contact") || null,
                },
          );
          setNotice(
            "Professional-recorded payment saved. Stripe transactions and balances are unchanged.",
          );
          key.current = null;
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
      {!bookingId && (
        <>
          <label>
            External service or receipt description
            <input name="description" required maxLength={120} />
          </label>
          <label>
            Private contact (optional)
            <select name="contact" defaultValue={defaultContactId || ""}>
              <option value="">No linked contact</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <p>
            This external receipt does not create or confirm a GLOHAUS
            appointment or change any platform fee.
          </p>
        </>
      )}
      <label>
        Amount actually received (£)
        <input
          name="amount"
          type="number"
          required
          min="0.01"
          max={
            allocate && maximum !== null
              ? (maximum / 100).toFixed(2)
              : "1000000"
          }
          step="0.01"
        />
      </label>
      <label>
        Payment method
        <select name="method">
          <option value="cash">Cash</option>
          <option value="bank_transfer">Bank transfer outside GLOHAUS</option>
          <option value="external_card">External card terminal</option>
          <option value="other">Other off-platform method</option>
        </select>
      </label>
      <label>
        Received on
        <input
          name="received"
          type="date"
          required
          max={londonDay()}
          defaultValue={londonDay()}
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={allocate}
          disabled={maximum === null || maximum <= 0}
          onChange={(e) => setAllocate(e.target.checked)}
        />{" "}
        Apply this receipt to the known service balance
      </label>
      <p>
        Unallocated receipts remain bookkeeping records only. They do not mark
        an unknown, refunded, disputed or cancelled balance as settled.
      </p>
      <label>
        Private bookkeeping reference
        <textarea name="note" maxLength={300} />
      </label>
      <label>
        <input name="confirmed" type="checkbox" required /> I confirm I actually
        received this money outside GLOHAUS. This is my bookkeeping record, not
        a Stripe-verified transaction.
      </label>
      <button className="button" disabled={busy}><ActionLoading busy={Boolean(busy)}>
        Record received payment
      </ActionLoading></button>
      <p role="status">{notice}</p>
    </form>
  );
}
export function VoidRecordedPayment({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  return (
    <div>
      <button
        className="button secondary small"
        disabled={busy}
        onClick={async () => {
          const reason = prompt(
            "Why should this bookkeeping entry be voided? This does not refund or move money.",
          );
          if (!reason?.trim() || busy) return;
          setBusy(true);
          try {
            await save("/api/v1/professional/business/settlements", "DELETE", {
              id,
              reason,
            });
            router.refresh();
          } catch (e) {
            setNotice((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      ><ActionLoading busy={Boolean(busy)}>
        Void entry
      </ActionLoading></button>
      <p role="status">{notice}</p>
    </div>
  );
}
export function ReserveWaitingSlot({
  offerId,
  href,
}: {
  offerId: string;
  href: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  return (
    <span>
      <button
        className="button small"
        disabled={busy}
        onClick={async () => {
          if (busy) return;
          setBusy(true);
          try {
            const h = await save("/api/v1/waiting-list/hold", "POST", {
              offerId,
            });
            setNotice(
              `Reserved until ${new Date(h.expires_at).toLocaleTimeString("en-GB", { timeZone: "Europe/London" })} London. Continue to review the policy and pay.`,
            );
            router.push(href);
          } catch (e) {
            setNotice((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      ><ActionLoading busy={Boolean(busy)}>
        Reserve temporarily and review
      </ActionLoading></button>
      <span role="status">{notice}</span>
    </span>
  );
}
export function ReleaseWaitingSlot({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  return (
    <span>
      <button
        className="button secondary small"
        disabled={busy}
        onClick={async () => {
          if (busy) return;
          setBusy(true);
          try {
            await save("/api/v1/waiting-list/hold", "DELETE", { id });
            router.refresh();
          } catch (e) {
            setNotice((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      ><ActionLoading busy={Boolean(busy)}>
        Release reservation
      </ActionLoading></button>
      <span role="status">{notice}</span>
    </span>
  );
}

export function WaitingHoldStatus({ offerId }: { offerId: string }) {
  const router = useRouter();
  const [hold, setHold] = useState<{ id: string; expires_at: string } | null>(
      null,
    ),
    [now, setNow] = useState(0),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/v1/waiting-list/hold?offerId=" + encodeURIComponent(offerId), {
      signal: abort.signal,
    })
      .then(async (r) => {
        if (r.ok) {
          const data = await r.json();
          setHold(data.hold || null);
          setNow(Date.now());
        }
      })
      .catch(() => {});
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      abort.abort();
      clearInterval(timer);
    };
  }, [offerId]);
  if (!hold) return null;
  const seconds = Math.max(
    0,
    Math.ceil((Date.parse(hold.expires_at) - now) / 1000),
  );
  return (
    <aside
      className="booking-help"
      aria-label="Temporary appointment reservation"
    >
      <strong>
        {seconds > 0
          ? `Your offered appointment is reserved for ${Math.floor(seconds / 60)}m ${seconds % 60}s.`
          : "Your temporary reservation has expired."}
      </strong>
      <p>
        The reservation applies to the offered service and time. Availability,
        price and policy are checked again at checkout. Release it before
        choosing another service. No payment is made by reserving.
      </p>
      {seconds > 0 && (
        <button
          type="button"
          className="button secondary small"
          disabled={busy}
          onClick={async () => {
            if (busy) return;
            setBusy(true);
            try {
              await save("/api/v1/waiting-list/hold", "DELETE", {
                id: hold.id,
              });
              setHold(null);
              router.refresh();
            } catch (e) {
              setNotice((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        ><ActionLoading busy={Boolean(busy)}>
          Release this reservation
        </ActionLoading></button>
      )}
      <span role="status">{notice}</span>
    </aside>
  );
}

export function WaitingDeliveryPreferences({
  emailEnabled,
  pushEnabled,
}: {
  emailEnabled: boolean;
  pushEnabled: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  return (
    <form
      className="editor-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        const f = new FormData(e.currentTarget);
        try {
          await save("/api/v1/waiting-list/preferences", "PUT", {
            emailEnabled: f.get("email") === "on",
            pushEnabled: f.get("push") === "on",
          });
          setNotice(
            "Waiting-list delivery preferences saved. Appointment reminders are unchanged.",
          );
        } catch (e) {
          setNotice((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        <input type="checkbox" name="email" defaultChecked={emailEnabled} />{" "}
        Email me about waiting-list offers
      </label>
      <label>
        <input type="checkbox" name="push" defaultChecked={pushEnabled} /> Allow
        waiting-list push alerts on my enabled devices
      </label>
      <p>
        Device alerts also follow your global reminder push preference. Offers
        remain visible here if you turn off email and push. An alert already
        being sent cannot be recalled.
      </p>
      <button className="button" disabled={busy}><ActionLoading busy={Boolean(busy)}>
        Save offer alert preferences
      </ActionLoading></button>
      <p role="status">{notice}</p>
    </form>
  );
}
