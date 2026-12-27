"use client";
import { useState } from "react";
import { academyCategories } from "@/modules/academy/contract";
import {
  Submit,
  useAcademy,
  type Course,
  type Overview,
} from "./trainer-forms";
import styles from "./academy.module.css";
function localDate(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
function sessionValues(values: Record<string, string>) {
  const count = Number(values.sessionCount);
  const sessions = Array.from({ length: count }, (_, i) => ({
    starts_at: new Date(values[`sessionStart${i}`]).toISOString(),
    ends_at: new Date(values[`sessionEnd${i}`]).toISOString(),
  }));
  return {
    sessions,
    starts_at: sessions[0].starts_at,
    ends_at: sessions[count - 1].ends_at,
  };
}
function SessionFields({ course }: { course?: Course }) {
  const initial = course?.sessions ?? [
    { starts_at: course?.starts_at ?? "", ends_at: course?.ends_at ?? "" },
  ];
  const [count, setCount] = useState(initial.length);
  return (
    <section>
      <h4>Course sessions</h4>
      <p>
        Enter each session in date order. One booking covers the whole
        programme.
      </p>
      <input type="hidden" name="sessionCount" value={count} />
      {Array.from({ length: count }, (_, i) => (
        <div className={styles.filters} key={i}>
          <label>
            Session {i + 1} start (device time)
            <input
              required
              type="datetime-local"
              name={`sessionStart${i}`}
              defaultValue={localDate(initial[i]?.starts_at)}
            />
          </label>
          <label>
            Session {i + 1} end (device time)
            <input
              required
              type="datetime-local"
              name={`sessionEnd${i}`}
              defaultValue={localDate(initial[i]?.ends_at)}
            />
          </label>
        </div>
      ))}
      <button
        type="button"
        disabled={count >= 30}
        onClick={() => setCount(count + 1)}
      >
        Add session
      </button>
      {count > 1 && (
        <button type="button" onClick={() => setCount(count - 1)}>
          Remove last session
        </button>
      )}
    </section>
  );
}
export function CourseEditor({ course: c }: { course?: Course }) {
  const [certificateType, setCertificateType] = useState(
    c?.qualification ?? "attendance",
  );
  const accredited = certificateType === "accredited";
  return (
    <details>
      <summary>{c ? "Edit draft" : "Create a course"}</summary>
      <Submit
        label="Save draft"
        build={(v) => ({
          action: "save",
          ...(c ? { id: c.id } : {}),
          title: v.title,
          description: v.description,
          category: v.category as (typeof academyCategories)[number],
          qualification: certificateType,
          accreditation: v.accreditation || null,
          ...sessionValues(v),
          venue: v.venue,
          level: v.level as
            "Beginner" | "Intermediate" | "Advanced" | "All levels",
          format: v.format as "in_person" | "online" | "blended",
          learning_outcomes: v.learning_outcomes,
          requirements: v.requirements,
          cancellation_terms: v.cancellation_terms,
          image_url: v.image_url || null,
          demonstration_url: v.demonstration_url || null,
          instructor_id: v.instructor_id || null,
          capacity: Number(v.capacity),
          price_pence: Math.round(Number(v.price) * 100),
          deposit_pence: v.deposit ? Math.round(Number(v.deposit) * 100) : null,
        })}
      >
        <label>
          Level
          <select required name="level" defaultValue={c?.level ?? "Beginner"}>
            {["Beginner", "Intermediate", "Advanced", "All levels"].map(
              (value) => (
                <option key={value}>{value}</option>
              ),
            )}
          </select>
        </label>
        <label>
          Format
          <select
            required
            name="format"
            defaultValue={c?.format ?? "in_person"}
          >
            <option value="in_person">In person</option>
            <option value="online">Online</option>
            <option value="blended">Blended</option>
          </select>
        </label>
        <label>
          What learners will learn
          <textarea
            required
            name="learning_outcomes"
            minLength={10}
            maxLength={2000}
            defaultValue={c?.learning_outcomes}
          />
        </label>
        <label>
          Essential requirements
          <textarea
            required
            name="requirements"
            minLength={5}
            maxLength={1000}
            defaultValue={c?.requirements}
          />
        </label>
        <label>
          Cancellation terms
          <textarea
            required
            name="cancellation_terms"
            minLength={10}
            maxLength={1500}
            defaultValue={c?.cancellation_terms}
          />
        </label>
        <InstructorSelect current={c?.instructor_id} />
        <label>
          Course image URL (private draft only)
          <input
            name="image_url"
            type="url"
            maxLength={1000}
            defaultValue={c?.image_url ?? ""}
            placeholder="https://"
          />
        </label>
        <label>
          Course demonstration video URL (private draft only)
          <input
            name="demonstration_url"
            type="url"
            maxLength={1000}
            defaultValue={c?.demonstration_url ?? ""}
            placeholder="https://"
          />
        </label>
        <label>
          Title
          <input
            required
            name="title"
            minLength={3}
            maxLength={120}
            defaultValue={c?.title}
          />
        </label>
        <label>
          Category
          <select required name="category" defaultValue={c?.category}>
            {academyCategories.map((cat) => (
              <option key={cat}>{cat}</option>
            ))}
          </select>
        </label>
        <label>
          What learners will cover
          <textarea
            required
            name="description"
            minLength={10}
            maxLength={2000}
            defaultValue={c?.description}
          />
        </label>
        <label>
          Qualification
          <select
            value={certificateType}
            onChange={(e) =>
              setCertificateType(e.target.value as typeof certificateType)
            }
          >
            <option value="attendance">Attendance certificate</option>
            <option value="completion">Completion certificate</option>
            <option value="none">No certificate</option>
            <option value="accredited">Accredited qualification</option>
          </select>
        </label>
        {accredited && (
          <label>
            Awarding body and accreditation reference
            <input
              required
              name="accreditation"
              maxLength={300}
              defaultValue={c?.accreditation ?? ""}
            />
          </label>
        )}
        <label>
          Venue
          <input
            name="venue"
            required
            minLength={3}
            maxLength={250}
            defaultValue={c?.venue}
          />
        </label>
        <small>
          Enter dates in your device’s local time. Course listings use UK time.
        </small>
        <SessionFields course={c} />
        <label>
          Places
          <input
            name="capacity"
            type="number"
            min={1}
            max={500}
            required
            defaultValue={c?.capacity}
          />
        </label>
        <label>
          Full price (£)
          <input
            name="price"
            type="number"
            min="0.01"
            step="0.01"
            required
            defaultValue={c && c.price_pence / 100}
          />
        </label>
        <label>
          Optional deposit (£)
          <input
            name="deposit"
            type="number"
            min="0.01"
            step="0.01"
            defaultValue={c?.deposit_pence ? c.deposit_pence / 100 : ""}
          />
        </label>
      </Submit>
    </details>
  );
}

function InstructorSelect({ current }: { current?: string | null }) {
  const { data } = useAcademy();
  const partner =
    data.trainers.find((t) => t.user_id === data.userId)?.kind === "partner";
  if (!partner) return null;
  return (
    <label>
      Instructor
      <select name="instructor_id" required defaultValue={current ?? ""}>
        <option value="" disabled>
          Choose a verified instructor
        </option>
        {data.instructors
          ?.filter((i) => i.status === "verified")
          .map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
      </select>
    </label>
  );
}
export function InstructorEditor({
  instructor,
}: {
  instructor?: NonNullable<Overview["instructors"]>[number];
}) {
  return (
    <details>
      <summary>
        {instructor ? `Edit ${instructor.name}` : "Add an instructor"}
      </summary>
      {instructor && (
        <p>
          Changes require verification before linked courses appear in discovery
          again.
        </p>
      )}
      <Submit
        label="Submit instructor for verification"
        build={(v) => ({
          action: "saveInstructor",
          ...(instructor ? { id: instructor.id } : {}),
          name: v.name,
          biography: v.biography,
          evidence: v.evidence,
        })}
      >
        <label>
          Instructor name
          <input
            required
            name="name"
            minLength={2}
            maxLength={120}
            defaultValue={instructor?.name}
          />
        </label>
        <label>
          Instructor biography
          <textarea
            name="biography"
            maxLength={2000}
            defaultValue={instructor?.biography}
          />
        </label>
        <label>
          Verification references
          <textarea
            required
            name="evidence"
            minLength={5}
            maxLength={500}
            placeholder="Supply fresh references. Do not enter identity documents."
          />
        </label>
      </Submit>
    </details>
  );
}
