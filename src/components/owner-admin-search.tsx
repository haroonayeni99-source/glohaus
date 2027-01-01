"use client";

import { useRouter } from "next/navigation";
import { adminStandaloneToolRoutes } from "@/components/admin-tool-guide";
import { openAdminSection } from "@/components/admin-workspace-view";
import { Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import {
  adminToolGuide,
  matchesAdminTool,
} from "@/components/admin-tool-guide";

type SearchItem = {
  key: string;
  label: string;
  detail: string;
  targetId: string;
};

const staticItems: SearchItem[] = [
  [
    "applications",
    "Applications",
    "Professional, trainer and partnership evidence",
    "applications",
  ],
  [
    "academy-management",
    "Academy Management",
    "Trainers, partnerships and courses",
    "academy-management",
  ],
  [
    "release-controls",
    "Feature & Release Control",
    "Manage individual feature availability",
    "release-controls",
  ],
  [
    "examples",
    "Example profiles",
    "Show, hide or restore fictional profiles",
    "profile-examples",
  ],
  [
    "website",
    "Website ON / OFF",
    "Public access and maintenance",
    "website-status",
  ],
  [
    "homepage",
    "Homepage images",
    "Change desktop and mobile photos",
    "homepage-media",
  ],
  ["marketing", "Marketing", "Campaigns and feature feedback", "marketing"],
  ["settings", "Website wording", "Community names", "settings"],
  [
    "categories",
    "Service Categories",
    "Beauty services shown in search",
    "categories",
  ],
  [
    "product-categories",
    "Product Categories",
    "Add edit remove marketplace product categories",
    "product-categories",
  ],
  ["shop-fees", "Shop Fees", "Marketplace commission", "shop-fees"],
  [
    "backend",
    "Platform Health",
    "Background tasks and emails",
    "backend-health",
  ],
  [
    "notifications",
    "Notification delivery",
    "Professional push devices, retries and delivery outcomes",
    "push-delivery-health",
  ],
  [
    "payment-readiness",
    "Payment setup",
    "Check booking payments and payouts",
    "payment-readiness",
  ],
  [
    "email-readiness",
    "Email setup",
    "Check booking emails and sign-in security",
    "email-readiness",
  ],
  [
    "email-health",
    "Email Delivery",
    "Delivery outcomes",
    "email-delivery-health",
  ],
  [
    "refund-appeals",
    "Refund appeals",
    "Review customer refund requests",
    "refund-appeals",
  ],
  [
    "disputes",
    "Payment disputes",
    "Booking dispute responses",
    "payment-disputes",
  ],
  ["overview", "Overview", "Owner dashboard", "overview"],
  ["users", "Users", "Manage accounts, restrictions and deletion", "users"],
  [
    "professionals",
    "Professionals",
    "Professional account management",
    "professionals",
  ],
  ["bookings", "Bookings", "Booking overview", "bookings"],
  ["orders", "Orders", "Shop order oversight", "orders"],
  ["payments", "Payments & Payouts", "Finance and payouts", "payments"],
  ["analytics", "Analytics", "Platform analytics", "analytics"],
  [
    "live",
    "Verification & LIVE",
    "Verification and LIVE access",
    "live-access",
  ],
  ["content", "Posts & Stories", "Content moderation", "content"],
  ["reports", "Safety reports", "Safety reports", "reports"],
  ["reviews", "Reviews", "Review moderation", "reviews"],
  [
    "auth",
    "Sign-ups & sign-ins",
    "Email confirmation and account setup",
    "auth-accounts",
  ],
  [
    "commission",
    "Commission & Pricing",
    "Professional commission controls",
    "professional-commission",
  ],
  ["fee", "Booking Fee", "Customer booking fee", "booking-fee"],
  [
    "referrals",
    "Customer Acquisition & Growth",
    "Professional referral leaderboard",
    "referrals",
  ],
  ["staff", "Admins & Access", "Staff roles and permissions", "staff"],
  ["audit", "Audit Log", "Owner action history", "audit"],
  [
    "support",
    "Support & Disputes",
    "Handle enquiries and complaints",
    "support",
  ],
  [
    "founding",
    "Founding Programme Controls",
    "Manage launch enrolment",
    "founding-programme",
  ],
  [
    "policies",
    "Professional Policies",
    "Review booking terms",
    "professional-policies",
  ],
  [
    "activity",
    "Inactive Professionals",
    "Review activity reminders",
    "professional-activity",
  ],
  [
    "arrival",
    "Arrival & communications",
    "Review journey settings",
    "arrival-management",
  ],
].map(([key, label, detail, targetId]) => ({
  key,
  label,
  detail: adminToolGuide[targetId]?.purpose ?? detail,
  targetId,
}));

export function OwnerAdminSearch({
  users,
  professionals,
  bookings,
  owner = false,
}: {
  owner?: boolean;
  users: { id: string; display_name: string; email: string; roles: string[] }[];
  professionals: { id: string; business_name: string }[];
  bookings: {
    id: string;
    service_name: string;
    professional_name: string;
    customer_name: string;
  }[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const dynamic: SearchItem[] = [
      ...users.map((user) => ({
        key: `user-${user.id}`,
        label: user.display_name,
        detail: `${user.email} · ${user.roles.join(", ") || "user"}`,
        targetId: `user-${user.id}`,
      })),
      ...professionals.map((pro) => ({
        key: `pro-${pro.id}`,
        label: pro.business_name,
        detail: "Professional profile",
        targetId: `professional-${pro.id}`,
      })),
      ...bookings.map((booking) => ({
        key: `booking-${booking.id}`,
        label: booking.service_name,
        detail: `${booking.customer_name} · ${booking.professional_name}`,
        targetId: `booking-${booking.id}`,
      })),
    ];

    return [
      ...staticItems.filter(
        (item) => owner || !adminStandaloneToolRoutes[item.targetId],
      ),
      ...dynamic,
    ]
      .filter((item) =>
        staticItems.includes(item)
          ? matchesAdminTool(item.targetId, item.label, q)
          : `${item.label} ${item.detail}`.toLowerCase().includes(q),
      )
      .filter(
        (item) =>
          typeof document !== "undefined" &&
          (adminStandaloneToolRoutes[item.targetId] ||
            document.getElementById(item.targetId) ||
            (item.key.startsWith("user-") && document.getElementById("users"))),
      )
      .sort(
        (a, b) =>
          Number(!a.label.toLowerCase().startsWith(q)) -
          Number(!b.label.toLowerCase().startsWith(q)),
      )
      .slice(0, 8);
  }, [bookings, professionals, query, users, owner]);

  function go(targetId: string) {
    const route = adminStandaloneToolRoutes[targetId];
    if (route) {
      setOpen(false);
      router.push(route);
      return;
    }
    window.dispatchEvent(new Event("glohaus:admin-search-reveal"));
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        openAdminSection(targetId);
        const target = document.getElementById(targetId);
        if (!target) return;
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        history.replaceState(history.state, "", `#${targetId}`);
        target.classList.add("owner-search-hit");
        window.setTimeout(
          () => target.classList.remove("owner-search-hit"),
          1400,
        );
      }),
    );
    setOpen(false);
  }

  return (
    <div className="owner-admin-search">
      <div className="owner-search-shortcut">
        <Search size={17} aria-hidden />
        <input
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && results[0]) {
              event.preventDefault();
              go(results[0].targetId);
            }
            if (event.key === "Escape") setOpen(false);
          }}
          placeholder="Search applications, tools or accounts…"
          aria-label="Search Owner controls"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setQuery("")}
          >
            <X size={14} />
          </button>
        )}
      </div>
      {open && query.trim() && (
        <div className="owner-search-results" role="listbox">
          {results.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => go(item.targetId)}
            >
              <strong>{item.label}</strong>
              <small>{item.detail}</small>
            </button>
          ))}
          {!results.length && (
            <p>
              No results. Try a name, email or tool such as Categories, Website
              or Email.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
