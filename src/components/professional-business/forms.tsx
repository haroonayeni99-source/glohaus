"use client";
import { ActionLoading } from "@/components/loading-system";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
async function send(url: string, method: string, body: unknown) {
  const r = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok)
    throw Error(
      r.status === 409
        ? "This record changed or the request conflicts with an existing record. Refresh before trying again."
        : "Could not save. Your entries are still here; please try again.",
    );
  return data;
}
export function ClientNotes({
  id,
  note,
  version,
  updatedAt = null,
}: {
  id: string;
  note: string;
  version: number;
  updatedAt?: string | null;
}) {
  const [value, setValue] = useState(note),
    [savedValue, setSavedValue] = useState(note),
    [lastSaved, setLastSaved] = useState(updatedAt),
    [current, setCurrent] = useState(version),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const running = useRef(false);
  const dirty = value !== savedValue;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  return (
    <form
      className="editor-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (running.current) return;
        running.current = true;
        setBusy(true);
        setNotice("");
        try {
          const data = await send(
            `/api/v1/professional/clients/${id}/record`,
            "PUT",
            { note: value, version: current },
          );
          setCurrent(data.version);
          setSavedValue(value);
          setLastSaved(
            typeof data.updated_at === "string" ? data.updated_at : null,
          );
          setNotice("Private note saved.");
        } catch (error) {
          setNotice((error as Error).message);
        } finally {
          running.current = false;
          setBusy(false);
        }
      }}
    >
      <label>
        Private business note
        <textarea
          aria-label="Private business note"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={4000}
          rows={5}
        />
      </label>
      <p aria-live="polite">
        {value.length.toLocaleString("en-GB")} / 4,000 characters
        {dirty ? " · Unsaved changes. Save before leaving this page." : ""}
      </p>
      {lastSaved && Number.isFinite(Date.parse(lastSaved)) && (
        <p>
          Last saved{" "}
          {new Intl.DateTimeFormat("en-GB", {
            timeZone: "Europe/London",
            dateStyle: "medium",
            timeStyle: "short",
          }).format(new Date(lastSaved))}{" "}
          London time.
        </p>
      )}
      <p>
        Visible only to your professional account. Use this for service
        preferences and operational notes. Keep payment details and sensitive
        health information out of this note; use the existing consent-based
        booking preparation process for consultations and patch tests.
      </p>
      <button className="button" disabled={busy}><ActionLoading busy={Boolean(busy)}>
        {busy ? "Saving…" : "Save private note"}
      </ActionLoading></button>
      {notice && <p role="status">{notice}</p>}
    </form>
  );
}
export function ExpenseForm() {
  const [today] = useState(() =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/London",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date()),
  );
  const router = useRouter(),
    running = useRef(false),
    requestId = useRef<string | null>(null);
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  return (
    <form
      className="editor-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (running.current) return;
        const form = e.currentTarget,
          fields = new FormData(form);
        const pounds = String(fields.get("amount"));
        if (!/^\d+(\.\d{1,2})?$/.test(pounds)) {
          setNotice(
            "Enter an amount in pounds with no more than two decimal places.",
          );
          return;
        }
        const amountPence = Math.round(Number(pounds) * 100);
        running.current = true;
        setBusy(true);
        setNotice("");
        requestId.current ??= crypto.randomUUID();
        try {
          await send("/api/v1/professional/business/expenses", "POST", {
            id: requestId.current,
            incurredOn: fields.get("date"),
            category: fields.get("category"),
            description: fields.get("description"),
            amountPence,
          });
          requestId.current = null;
          form.reset();
          setNotice(
            "Expense recorded. This creates a bookkeeping record and does not make a payment.",
          );
          router.refresh();
        } catch (error) {
          setNotice((error as Error).message);
        } finally {
          running.current = false;
          setBusy(false);
        }
      }}
    >
      <label>
        Date paid
        <input
          name="date"
          type="date"
          required
          max={today}
          defaultValue={today}
        />
      </label>
      <label>
        Category
        <select name="category">
          {[
            "supplies",
            "travel",
            "premises",
            "training",
            "equipment",
            "other",
          ].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Description
        <input
          name="description"
          maxLength={200}
          required
          placeholder="Business expense; no card or client details"
        />
      </label>
      <label>
        Amount (£)
        <input
          name="amount"
          inputMode="decimal"
          required
          pattern="[0-9]+(\.[0-9]{1,2})?"
        />
      </label>
      <button className="button" disabled={busy}><ActionLoading busy={Boolean(busy)}>
        {busy ? "Saving…" : "Record expense"}
      </ActionLoading></button>
      {notice && <p role="status">{notice}</p>}
    </form>
  );
}
export function VoidExpense({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  return (
    <span>
      <button
        className="button small"
        disabled={busy}
        onClick={async () => {
          if (
            busy ||
            !window.confirm(
              "Void this expense? The record will remain for your audit trail.",
            )
          )
            return;
          setBusy(true);
          try {
            await send("/api/v1/professional/business/expenses", "DELETE", {
              id,
            });
            router.refresh();
          } catch (error) {
            setNotice((error as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      ><ActionLoading busy={Boolean(busy)}>
        {busy ? "Saving…" : "Void expense"}
      </ActionLoading></button>
      {notice && <span role="status">{notice}</span>}
    </span>
  );
}
export function ShareBooking({
  url,
  serviceId,
}: {
  url: string;
  serviceId?: string;
}) {
  const [notice, setNotice] = useState("");
  const [channel, setChannel] = useState("direct");
  const tracked = new URL(url);
  tracked.searchParams.set("via", channel);
  const shareUrl = tracked.toString();
  const whatsapp = new URL(shareUrl);
  whatsapp.searchParams.set("via", "whatsapp");
  return (
    <div>
      <label>
        Booking-link channel
        <select value={channel} onChange={(e) => setChannel(e.target.value)}>
          {[
            "direct",
            "instagram",
            "tiktok",
            "whatsapp",
            "facebook",
            "other",
          ].map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
      <p>
        Copy a link for your profile, bio or post. Customers can optionally
        consent to booking-source analytics; the channel is not treated as
        verified advertising origin.
      </p>
      <p>
        <a href={shareUrl}>{shareUrl}</a>
      </p>
      <button
        type="button"
        className="button"
        onClick={async () => {
          try {
            if (navigator.share)
              await navigator.share({
                title: "Book with me on GLOHAUS",
                url: shareUrl,
              });
            else await navigator.clipboard.writeText(shareUrl);
            setNotice("Sharing completed or link copied.");
          } catch {
            setNotice("You can select and copy the booking link above.");
          }
        }}
      >
        Share booking page
      </button>{" "}
      <button
        type="button"
        className="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(shareUrl);
            setNotice("Booking link copied.");
          } catch {
            setNotice("You can select and copy the booking link above.");
          }
        }}
      >
        Copy booking link
      </button>{" "}
      <a
        className="button"
        href={`/api/v1/professional/business/booking-qr${serviceId ? `?serviceId=${encodeURIComponent(serviceId)}` : ""}`}
      >
        Download booking QR code
      </a>
      <a
        className="button"
        target="_blank"
        rel="noopener noreferrer"
        href={`https://wa.me/?text=${encodeURIComponent("Book with me on GLOHAUS: " + whatsapp.toString())}`}
      >
        Share on WhatsApp
      </a>
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
export function WaitingListForm({
  serviceId,
  initialDate,
}: {
  serviceId: string;
  initialDate?: string;
}) {
  const router = useRouter(),
    running = useRef(false);
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const [bounds] = useState(() => {
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/London",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    return {
      today,
      max: new Date(Date.parse(today) + 90 * 86400000)
        .toISOString()
        .slice(0, 10),
    };
  });
  const { today, max } = bounds;
  return (
    <form
      className="editor-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (running.current) return;
        running.current = true;
        setBusy(true);
        const f = new FormData(e.currentTarget);
        try {
          await send("/api/v1/waiting-list", "POST", {
            serviceId,
            fromDate: f.get("from"),
            untilDate: f.get("until"),
            startMinute: Number(f.get("start")),
            endMinute: Number(f.get("end")),
            consent: f.get("consent") === "on",
          });
          setNotice(
            "You are on the waiting list. A notification is an invitation to check availability, not a reserved appointment.",
          );
          router.refresh();
        } catch (error) {
          setNotice((error as Error).message);
        } finally {
          running.current = false;
          setBusy(false);
        }
      }}
    >
      <label>
        From date
        <input
          name="from"
          type="date"
          min={today}
          max={max}
          defaultValue={initialDate || today}
          required
        />
      </label>
      <label>
        Until date
        <input
          name="until"
          type="date"
          min={today}
          max={max}
          defaultValue={initialDate || today}
          required
        />
      </label>
      <label>
        Earliest start (London time)
        <select name="start" defaultValue="0">
          {Array.from({ length: 24 }, (_, h) => (
            <option key={h} value={h * 60}>
              {String(h).padStart(2, "0")}:00
            </option>
          ))}
        </select>
      </label>
      <label>
        Latest finish (London time)
        <select name="end" defaultValue="1440">
          {Array.from({ length: 24 }, (_, h) => (
            <option key={h} value={(h + 1) * 60}>
              {h === 23 ? "Midnight" : String(h + 1).padStart(2, "0") + ":00"}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input type="checkbox" name="consent" required /> I want availability
        notifications for this service and agree to share my name and requested
        dates with this professional. Email and push follow my notification
        preferences. I will review current prices and policies before booking.
      </label>
      <button className="button" disabled={busy}><ActionLoading busy={Boolean(busy)}>
        {busy ? "Saving…" : "Join or update waiting list"}
      </ActionLoading></button>
      {notice && <p role="status">{notice}</p>}
    </form>
  );
}
export function WithdrawWaiting({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  return (
    <div>
      <button
        className="button small"
        disabled={busy}
        onClick={async () => {
          if (busy) return;
          setBusy(true);
          try {
            await send("/api/v1/waiting-list", "DELETE", { id });
            router.refresh();
          } catch (error) {
            setNotice((error as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      ><ActionLoading busy={Boolean(busy)}>
        Leave waiting list
      </ActionLoading></button>
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
