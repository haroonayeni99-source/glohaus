"use client";
import { upload } from "@vercel/blob/client";
import { useState } from "react";
import { VIDEO_MAX_BYTES } from "@/modules/media/limits";
import {
  academyVideoTypes,
  academyVideoSubmission,
} from "@/modules/academy/videos";
export function AcademyVideoUpload({
  trainerId,
  onSaved,
}: {
  trainerId: string;
  onSaved: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  return (
    <details>
      <summary>Submit a portfolio video for review</summary>
      <p>
        Upload your own video only. Obtain permission for every identifiable
        person and all audio. Remove private certificate details and embedded
        personal information before uploading. Videos are not transcoded or
        stripped of metadata. Maximum 250 MB.
      </p>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          const form = event.currentTarget,
            data = new FormData(form),
            file = data.get("video");
          if (
            !(file instanceof File) ||
            file.size < 1 ||
            file.size > VIDEO_MAX_BYTES ||
            !Object.hasOwn(academyVideoTypes, file.type)
          ) {
            setMessage("Choose an MP4, WebM or MOV video within 250 MB.");
            return;
          }
          const metadata = academyVideoSubmission.safeParse({
            trainerId,
            id: crypto.randomUUID(),
            altText: data.get("altText"),
            identifiablePeople: Number(data.get("people")),
            consentReferences: String(data.get("references") ?? "")
              .split("\n")
              .map((v) => v.trim())
              .filter(Boolean),
            consentConfirmed: data.get("consent") === "on",
            certificateDetailsHidden: data.get("redacted") === "on",
          });
          if (!metadata.success) {
            setMessage(
              "Check the description, permissions and privacy confirmations.",
            );
            return;
          }
          setBusy(true);
          try {
            const p = metadata.data;
            await upload(
              `academy/videos/${trainerId}/${p.id}.${academyVideoTypes[file.type as keyof typeof academyVideoTypes]}`,
              file,
              {
                access: "private",
                handleUploadUrl: "/api/academy/videos",
                clientPayload: JSON.stringify(p),
              },
            );
            setMessage(
              "Upload received privately. Registration and independent review must complete before publication. Refresh the media list shortly.",
            );
            form.reset();
            await onSaved();
          } catch {
            setMessage(
              "Upload could not be confirmed. Refresh before retrying.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Video
          <input
            required
            name="video"
            type="file"
            accept="video/mp4,video/webm,video/quicktime"
          />
        </label>
        <label>
          Description
          <input required name="altText" minLength={3} maxLength={200} />
        </label>
        <label>
          Identifiable people
          <input
            required
            name="people"
            type="number"
            min={0}
            max={100}
            defaultValue={0}
          />
        </label>
        <label>
          Permission reference for each person, one per line
          <textarea name="references" maxLength={50100} />
        </label>
        <label>
          <input required type="checkbox" name="consent" />I hold permission for
          public Academy portfolio use of this video and its audio.
        </label>
        <label>
          <input required type="checkbox" name="redacted" />I removed personal
          certificate details and other private information.
        </label>
        <button disabled={busy}>
          {busy ? "Uploading…" : "Submit private video"}
        </button>
        <p role="status">{message}</p>
      </form>
    </details>
  );
}
