"use client";
import { WorkspaceLoadError } from "@/components/workspace-load-error";
export default function Error() {
  return (
    <WorkspaceLoadError
      label="Your services"
      retryHref="/professional/services"
      backHref="/professional"
      backLabel="Back to Professional Hub"
    />
  );
}
