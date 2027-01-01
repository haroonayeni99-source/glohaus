"use client";
import { WorkspaceLoadError } from "@/components/workspace-load-error";
export default function Error() {
  return (
    <WorkspaceLoadError
      label="Bookings"
      retryHref="/professional/bookings"
      backHref="/professional"
      backLabel="Back to Professional Hub"
    />
  );
}
