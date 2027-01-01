"use client";
import { WorkspaceLoadError } from "@/components/workspace-load-error";
export default function Error() {
  return (
    <WorkspaceLoadError
      label="Orders"
      retryHref="/professional/orders"
      backHref="/professional"
      backLabel="Back to Professional Hub"
    />
  );
}
