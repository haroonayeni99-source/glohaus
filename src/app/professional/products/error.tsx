"use client";
import { WorkspaceLoadError } from "@/components/workspace-load-error";
export default function Error() {
  return (
    <WorkspaceLoadError
      label="Your products"
      retryHref="/professional/products"
      backHref="/professional"
      backLabel="Back to Professional Hub"
    />
  );
}
