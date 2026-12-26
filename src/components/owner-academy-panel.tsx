"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { AcademyOverview } from "@/modules/academies/domain";
export function OwnerAcademyPanel({ data }: { data: AcademyOverview }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/v1/admin/academies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      setMessage(
        response.ok
          ? "Saved. No messages or rewards were sent."
          : "Could not save. Check the cohort state, professional ID and required evidence.",
      );
      if (response.ok) {
        form.reset();
        router.refresh();
      }
    } catch {
      setMessage("Result could not be confirmed. Refresh before retrying.");
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <section className="admin-detail-card" style={{ padding: 24 }}>
        <h2>Create an academy cohort</h2>
        <form className="editor-form" onSubmit={save}>
          <input type="hidden" name="action" value="create" />
          <label>
            Academy name
            <input
              name="academy"
              required
              minLength={2}
              maxLength={120}
              disabled={pending}
            />
          </label>
          <label>
            Cohort name
            <input
              name="cohort"
              required
              minLength={2}
              maxLength={120}
              disabled={pending}
            />
          </label>
          <label>
            Reason
            <input
              name="reason"
              required
              minLength={5}
              maxLength={300}
              disabled={pending}
            />
          </label>
          <button className="button" disabled={pending}>
            Create draft cohort
          </button>
        </form>
      </section>
      <section
        className="admin-detail-card"
        style={{ padding: 24, marginTop: 20 }}
      >
        <h2>Cohorts</h2>
        {!data.cohorts.length ? (
          <p>No cohorts yet.</p>
        ) : (
          data.cohorts.map((c) => (
            <article key={c.id}>
              <h3>
                {c.academy_name} · {c.cohort_name}
              </h3>
              <p>Status: {c.state}</p>
              <form className="editor-form" onSubmit={save}>
                <input type="hidden" name="action" value="state" />
                <input type="hidden" name="id" value={c.id} />
                <label>
                  Status
                  <select
                    name="state"
                    defaultValue={c.state}
                    disabled={pending}
                  >
                    <option value="draft">Draft</option>
                    <option value="active">Active</option>
                    <option value="closed">Closed</option>
                  </select>
                </label>
                <label>
                  Change reason
                  <input
                    name="reason"
                    required
                    minLength={5}
                    maxLength={300}
                    disabled={pending}
                  />
                </label>
                <button className="button small" disabled={pending}>
                  Save status
                </button>
              </form>
              {c.state === "active" && (
                <form className="editor-form" onSubmit={save}>
                  <input type="hidden" name="action" value="add" />
                  <input type="hidden" name="id" value={c.id} />
                  <label>
                    Existing professional ID
                    <input name="professionalId" required disabled={pending} />
                  </label>
                  <label>
                    Permission evidence for cohort membership
                    <input
                      name="permissionEvidence"
                      required
                      minLength={5}
                      maxLength={300}
                      disabled={pending}
                    />
                  </label>
                  <label>
                    Reason
                    <input
                      name="reason"
                      required
                      minLength={5}
                      maxLength={300}
                      disabled={pending}
                    />
                  </label>
                  <button className="button small" disabled={pending}>
                    Add professional
                  </button>
                </form>
              )}
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Professional</th>
                      <th>Published</th>
                      <th>Services</th>
                      <th>Hours</th>
                      <th>Completed paid bookings</th>
                      <th>Membership</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.members
                      .filter((m) => m.cohortId === c.id)
                      .map((m) => (
                        <tr key={m.professionalId}>
                          <td>
                            {m.businessName || "Unnamed professional"}
                            <br />
                            <small>{m.professionalId}</small>
                          </td>
                          <td>{m.published ? "Yes" : "No"}</td>
                          <td>{m.services ? "Yes" : "No"}</td>
                          <td>{m.availability ? "Yes" : "No"}</td>
                          <td>{m.completedPaidBookings}</td>
                          <td>
                            <form onSubmit={save}>
                              <input
                                type="hidden"
                                name="action"
                                value="remove"
                              />
                              <input type="hidden" name="id" value={c.id} />
                              <input
                                type="hidden"
                                name="professionalId"
                                value={m.professionalId}
                              />
                              <label>
                                Removal reason
                                <input
                                  name="reason"
                                  required
                                  minLength={5}
                                  maxLength={300}
                                  disabled={pending}
                                />
                              </label>
                              <button
                                className="button small"
                                disabled={pending}
                              >
                                Remove membership
                              </button>
                            </form>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </article>
          ))
        )}
      </section>
      <p role="status" aria-live="polite">
        {message}
      </p>
    </>
  );
}
