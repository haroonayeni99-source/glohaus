"use client";
import { AcademyVideoUpload } from "./video-upload";
import Image from "next/image";
import Link from "@/components/branded-link";
import { useRef, useState, type FormEvent } from "react";
type Photo = {
  id: string;
  kind: string;
  destination?: string;
  mime_type?: string;
  alt_text: string;
  status: string;
  consent_references: string[];
  identifiable_people: number;
  certificate_details_hidden: boolean;
};
/** Originals stay on the device; only the flattened canvas is submitted. */
export function AcademyPhotos({
  courseId,
  trainerId,
  owner = false,
  preview = false,
}: {
  courseId?: string;
  trainerId?: string;
  owner?: boolean;
  preview?: boolean;
}) {
  const [photos, setPhotos] = useState<Photo[] | null>(null),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false),
    [people, setPeople] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null),
    original = useRef<HTMLImageElement | null>(null),
    start = useRef<{ x: number; y: number } | null>(null),
    suffix = owner ? "?owner=1" : "";
  async function reload() {
    const r = await fetch(
      `/api/academy/photos?${trainerId ? "trainer=" + trainerId : "course=" + courseId}${owner ? "&owner=1" : ""}`,
      { cache: "no-store" },
    );
    if (!r.ok) throw Error("Course photos are temporarily unavailable.");
    setPhotos((await r.json()).photos ?? []);
  }
  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = e.currentTarget,
      r = c.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * c.width) / r.width,
      y: ((e.clientY - r.top) * c.height) / r.height,
    };
  }
  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      c = canvas.current;
    if (!loaded || !c) return;
    setBusy(true);
    setMessage("");
    try {
      const v = new FormData(form),
        r = await fetch("/api/academy/photos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(trainerId
              ? { trainerId, destination: v.get("destination") }
              : { courseId }),
            kind: v.get("kind"),
            altText: v.get("altText"),
            identifiablePeople: people,
            consentReferences: Array.from({ length: people }, (_, i) =>
              String(v.get(`permission-${i}`) ?? ""),
            ),
            consentConfirmed: v.get("consent") === "on",
            certificateDetailsHidden: v.get("redacted") === "on",
            base64: c.toDataURL("image/webp", 0.85).split(",")[1],
          }),
        });
      if (!r.ok)
        throw Error(
          "Photo could not be submitted. Check permissions and certificate details, then retry.",
        );
      await reload();
      setMessage(
        "Submitted privately for review. This photo is not published yet.",
      );
      form.reset();
      setLoaded(false);
      original.current = null;
      setPeople(0);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function decision(e: FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    setBusy(true);
    const v = new FormData(e.currentTarget);
    try {
      const r = await fetch(`/api/academy/photos${suffix}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          action: v.get("action"),
          reason: v.get("reason"),
          checks: v.get("checks") === "on",
        }),
      });
      if (!r.ok)
        throw Error(
          "Photo change could not be saved. Check your access and retry.",
        );
      await reload();
      setMessage(
        "Photo updated. Withdrawn photos are immediately excluded from public viewing.",
      );
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open && !preview && photos === null)
          reload().catch((e) => setMessage(e.message));
      }}
    >
      <summary>
        {trainerId
          ? "Academy profile images and permissions"
          : "Course photos and permissions"}
      </summary>
      {trainerId && (
        <p>
          Permission must specifically cover public Academy profile, cover or
          portfolio use. Images and uploaded portfolio videos remain private
          until independently reviewed. Remote image/video URLs are private
          draft references.
        </p>
      )}
      <p>
        Share classes, demonstrations and certificate presentations only with
        permission from everyone identifiable. Keep permission records privately
        and explain public use and withdrawal. Hide names, signatures,
        certificate numbers, QR codes and other personal certificate details.
      </p>
      {preview ? (
        <p>Uploads are unavailable in this private sample preview.</p>
      ) : (
        <>
          <p role="status">{message}</p>
          {!owner && trainerId && (
            <AcademyVideoUpload trainerId={trainerId} onSaved={reload} />
          )}
          {!owner && (
            <form onSubmit={upload}>
              <label>
                Photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  required
                  onChange={(e) => {
                    setLoaded(false);
                    const f = e.target.files?.[0];
                    if (!f) return;
                    if (f.size > 12_000_000) {
                      setMessage("Choose a photo smaller than 12 MB.");
                      return;
                    }
                    const url = URL.createObjectURL(f),
                      img = new window.Image();
                    img.onload = () => {
                      const c = canvas.current;
                      if (c) {
                        const scale = Math.min(
                          1,
                          1200 / Math.max(img.width, img.height),
                        );
                        c.width = Math.round(img.width * scale);
                        c.height = Math.round(img.height * scale);
                        original.current = img;
                        c.getContext("2d")?.drawImage(
                          img,
                          0,
                          0,
                          c.width,
                          c.height,
                        );
                        setLoaded(true);
                      }
                      URL.revokeObjectURL(url);
                    };
                    img.onerror = () => {
                      URL.revokeObjectURL(url);
                      setMessage("This image could not be opened.");
                    };
                    img.src = url;
                  }}
                />
              </label>
              {trainerId && (
                <label>
                  Public use
                  <select name="destination" required>
                    <option value="profile">Profile image</option>
                    <option value="cover">Cover image</option>
                    <option value="portfolio">Portfolio image</option>
                  </select>
                </label>
              )}
              <label>
                Photo type
                <select name="kind" required>
                  <option value="class">Class</option>
                  <option value="demonstration">Demonstration</option>
                  <option value="certificate">Certificate presentation</option>
                </select>
              </label>
              <label>
                Image description
                <input name="altText" required minLength={3} maxLength={200} />
              </label>
              <p>
                Drag over personal details to cover them. For keyboard use,
                choose a photo with details already removed. Only the flattened
                preview below is submitted.
              </p>
              <canvas
                ref={canvas}
                aria-label="Photo preview; drag to cover personal details"
                style={{
                  maxWidth: "100%",
                  height: "auto",
                  touchAction: "none",
                  display: loaded ? "block" : "none",
                }}
                onPointerDown={(e) => {
                  start.current = point(e);
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerUp={(e) => {
                  const a = start.current,
                    b = point(e),
                    ctx = e.currentTarget.getContext("2d");
                  if (a && ctx) {
                    ctx.fillStyle = "#000";
                    ctx.fillRect(
                      Math.min(a.x, b.x),
                      Math.min(a.y, b.y),
                      Math.abs(b.x - a.x),
                      Math.abs(b.y - a.y),
                    );
                  }
                  start.current = null;
                }}
              />
              {loaded && (
                <button
                  type="button"
                  onClick={() => {
                    const c = canvas.current,
                      img = original.current;
                    if (c && img)
                      c.getContext("2d")?.drawImage(
                        img,
                        0,
                        0,
                        c.width,
                        c.height,
                      );
                  }}
                >
                  Reset redactions
                </button>
              )}
              <label>
                Number of identifiable people
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={people}
                  onChange={(e) =>
                    setPeople(
                      Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                    )
                  }
                />
              </label>
              {Array.from({ length: people }, (_, i) => (
                <label key={i}>
                  Private permission reference for person {i + 1}
                  <input
                    name={`permission-${i}`}
                    required
                    minLength={5}
                    maxLength={500}
                    placeholder="Permission record reference and date"
                  />
                </label>
              ))}
              <label>
                <input name="consent" type="checkbox" required />I have
                permission from every identifiable person for this public use
                and can provide the records for review.
              </label>
              <label>
                <input name="redacted" type="checkbox" required />I removed
                personal certificate details and checked the preview.
              </label>
              <button disabled={busy || !loaded}>
                Submit photo for review
              </button>
            </form>
          )}
          {photos?.map((p) => (
            <article key={p.id}>
              <h4>{p.alt_text}</h4>
              <p>
                {p.kind} · {p.status}
              </p>
              {p.status !== "withdrawn" &&
                (p.mime_type?.startsWith("video/") ? (
                  <video
                    src={`/api/academy/photo-review/${p.id}${suffix}`}
                    controls
                    preload="none"
                    aria-label={p.alt_text}
                  />
                ) : (
                  <Image
                    src={`/api/academy/photo-review/${p.id}${suffix}`}
                    alt={p.alt_text}
                    width={900}
                    height={600}
                    unoptimized
                    style={{ maxWidth: "100%", height: "auto" }}
                  />
                ))}
              {p.destination && p.destination !== "course" && (
                <p>Requested public use: {p.destination}</p>
              )}
              {owner && (
                <>
                  <p>
                    {p.identifiable_people} identifiable people; certificate
                    details{" "}
                    {p.certificate_details_hidden ? "hidden" : "not confirmed"}.
                  </p>
                  <ul>
                    {p.consent_references.map((ref, i) => (
                      <li key={i}>
                        Person {i + 1}: {ref}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {p.status !== "withdrawn" && (
                <form onSubmit={(e) => decision(e, p.id)}>
                  <label>
                    Action
                    <select name="action">
                      <option value="withdraw">Withdraw photo</option>
                      {owner && p.status === "pending" && (
                        <>
                          <option value="approve">Approve public photo</option>
                          <option value="reject">Reject photo</option>
                        </>
                      )}
                    </select>
                  </label>
                  {owner && (
                    <label>
                      <input name="checks" type="checkbox" />I checked
                      permission for this public use and all identifiable
                      people, image/video suitability, audio rights and
                      certificate redactions.
                    </label>
                  )}
                  <label>
                    Reason
                    <input
                      name="reason"
                      required
                      minLength={5}
                      maxLength={500}
                    />
                  </label>
                  <button disabled={busy}>Save photo decision</button>
                </form>
              )}
            </article>
          ))}
          <p>
            Withdraw a photo as soon as permission is withdrawn. This prevents
            future public viewing; visitor copies cannot be recalled. People
            pictured can contact GLOHAUS through Privacy complaints with the
            photo reference.
          </p>
        </>
      )}
    </details>
  );
}

export function PublicCoursePhotos({
  photos,
}: {
  photos?: { id: string; url: string; alt_text: string }[];
}) {
  if (!photos?.length) return null;
  return (
    <section aria-label="Course photos">
      {photos.map((photo) => (
        <figure key={photo.id}>
          <Image
            src={photo.url}
            alt={photo.alt_text}
            width={900}
            height={600}
            unoptimized
            style={{ maxWidth: "100%", height: "auto" }}
          />
          <figcaption>
            {photo.alt_text} ·{" "}
            <Link
              href={`/contact?topic=Privacy%20complaint&reference=Academy%20photo%20${photo.id}`}
            >
              Request photo removal
            </Link>
          </figcaption>
        </figure>
      ))}
    </section>
  );
}
