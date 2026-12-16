"use client";
import { useFormStatus } from "react-dom";
import type { ButtonHTMLAttributes } from "react";
import { ActionLoading } from "./loading-system";
/** Server-action forms use React's actual pending state; no click timer or new request. */
export function PendingSubmitButton({
  children,
  disabled,
  name,
  value,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  const { pending, data } = useFormStatus();
  const active =
    pending && (!name || value == null || data?.get(name) === String(value));
  return (
    <button
      {...props}
      name={name}
      value={value}
      disabled={disabled || pending}
      aria-busy={active}
    >
      <ActionLoading busy={active} matched={active}>
        {children}
      </ActionLoading>
    </button>
  );
}
