"use client";
import { WorkspaceLoadError } from "@/components/workspace-load-error";
export default function Error() {
  return (
    <WorkspaceLoadError
      label="Your bookings"
      retryHref="/account/bookings"
      backHref="/account"
      backLabel="Back to your account"
    />
  );
}
