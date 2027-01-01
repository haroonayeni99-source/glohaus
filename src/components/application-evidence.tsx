"use client";
import Image from "next/image";
import { useState } from "react";
export function ApplicationEvidence({
  applicationId,
  fileId,
  caption,
}: {
  applicationId: string;
  fileId: string;
  caption: string;
}) {
  const [open, setOpen] = useState(false),
    [failed, setFailed] = useState(false),
    [attempt, setAttempt] = useState(0);
  const path = `/api/v1/support/${encodeURIComponent(applicationId)}/evidence/${encodeURIComponent(fileId)}`;
  return (
    <section aria-label={caption || "Supporting evidence"}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Hide" : "View"} {caption || "supporting evidence"}
      </button>{" "}
      <a href={path} target="_blank" rel="noreferrer">
        Open separately
      </a>
      {open &&
        (failed ? (
          <p role="alert">
            This evidence could not be loaded. Check your sign-in and try again.{" "}
            <button
              type="button"
              onClick={() => {
                setFailed(false);
                setAttempt(attempt + 1);
              }}
            >
              Retry evidence
            </button>
          </p>
        ) : (
          <Image
            key={attempt}
            src={path + "?attempt=" + attempt}
            alt={caption || "Applicant supporting evidence"}
            unoptimized
            width={1200}
            height={1200}
            style={{ maxWidth: "100%", height: "auto" }}
            onError={() => setFailed(true)}
          />
        ))}
    </section>
  );
}
