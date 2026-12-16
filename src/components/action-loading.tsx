"use client";
import { useCallback, useState } from "react";
import { LoadingDots } from "./loading-dots";
// Weak DOM keys only: no identity data and no persistent or cross-account cache.
const activations = new WeakMap<HTMLButtonElement, number>();
let latestActivation = 0;
export function ActionLoading({
  busy,
  matched = false,
  children,
}: {
  busy: boolean;
  matched?: boolean;
  children?: React.ReactNode;
}) {
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const attach = useCallback((node: HTMLSpanElement | null) => {
    const target = node?.closest("button");
    if (!target) return;
    setButton(target);
    const form = target.closest("form");
    const activate = () => {
      activations.set(target, ++latestActivation);
    };
    const submit = (event: SubmitEvent) => {
      if (
        event.submitter === target ||
        (!event.submitter &&
          form?.querySelector('button[type="submit"],button:not([type])') ===
            target)
      )
        activate();
    };
    target.addEventListener("click", activate, true);
    form?.addEventListener("submit", submit, true);
    return () => {
      target.removeEventListener("click", activate, true);
      form?.removeEventListener("submit", submit, true);
    };
  }, []);
  // Claim the actual submitter on the pending edge. Independent concurrent actions
  // keep their own indicator; shared disabled flags do not light up sibling buttons.
  const [operation, setOperation] = useState({
    pending: busy,
    matched,
    active: busy && matched,
  });
  if (operation.pending !== busy || operation.matched !== matched) {
    setOperation({
      pending: busy,
      matched,
      active:
        busy &&
        (matched ||
          Boolean(
            button &&
            latestActivation > 0 &&
            activations.get(button) === latestActivation,
          )),
    });
  }
  return (
    <span
      ref={attach}
      className="gh-action-content"
      aria-busy={operation.active}
    >
      {operation.active && (
        <span aria-hidden="true">
          <LoadingDots />
        </span>
      )}
      {children}
    </span>
  );
}
