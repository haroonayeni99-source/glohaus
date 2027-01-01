"use client";
import { WorkspaceLoadError } from "@/components/workspace-load-error";
export default function Error() {
  return (
    <WorkspaceLoadError
      label="Your orders"
      retryHref="/account/orders"
      backHref="/account"
      backLabel="Back to your account"
    />
  );
}
