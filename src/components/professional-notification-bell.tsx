"use client";
import Link from "@/components/branded-link";
import { Bell } from "lucide-react";
import { useEffect, useState } from "react";
export function ProfessionalNotificationBell() {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let source: EventSource | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let enabled = true;
    const disconnect = () => {
      source?.close();
      source = undefined;
      if (retry) clearTimeout(retry);
      retry = undefined;
    };
    const receive = (event: MessageEvent) => {
      if (stopped || !enabled || document.visibilityState === "hidden") return;
      try {
        const data = JSON.parse(event.data);
        setUnread(data.unread);
        window.dispatchEvent(
          new CustomEvent("glohaus:notifications", { detail: data }),
        );
      } catch {}
    };
    const connect = () => {
      if (stopped || !enabled || document.visibilityState === "hidden") return;
      disconnect();
      source = new EventSource("/api/v1/notifications/stream");
      const current = source;
      source.addEventListener("notifications", receive);
      source.addEventListener("unavailable", () => {
        if (source !== current) return;
        disconnect();
        retry = setTimeout(connect, 10000);
      });
    };
    const identityChange = (event: Event) => {
      disconnect();
      enabled = Boolean((event as CustomEvent).detail.signedIn);
      setUnread(0);
      if ((event as CustomEvent).detail.signedIn) connect();
    };
    const visibilityChange = () => {
      if (document.visibilityState === "hidden") disconnect();
      else connect();
    };
    connect();
    window.addEventListener("glohaus:identity-change", identityChange);
    document.addEventListener("visibilitychange", visibilityChange);
    return () => {
      stopped = true;
      disconnect();
      window.removeEventListener("glohaus:identity-change", identityChange);
      document.removeEventListener("visibilitychange", visibilityChange);
    };
  }, []);
  return (
    <Link
      href="/notifications?view=professional"
      aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
    >
      <Bell size={14} aria-hidden />
      Notifications
      {unread > 0 && (
        <span aria-live="polite" className="pro-notification-badge">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}
