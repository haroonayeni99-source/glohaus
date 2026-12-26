import type { ReleaseMode } from "./policy";
export type ReleaseFeature = {
  id: string;
  name: string;
  recommended: ReleaseMode;
  readiness: string;
  boundaries: string[];
};
/** Recommendations are not activation records or proof of acceptance. */
export const releaseCatalogue: ReleaseFeature[] = [
  {
    id: "marketplace-services",
    name: "Professional discovery and service bookings",
    recommended: "public",
    readiness:
      "Preserve current production availability; existing booking and payment rules apply.",
    boundaries: ["navigation", "discovery", "new bookings", "checkout"],
  },
  {
    id: "marketplace-products",
    name: "Product Marketplace",
    recommended: "public",
    readiness:
      "Preserve current approved shop; fulfilment and refunds remain accessible when acquisition is paused.",
    boundaries: ["shop", "cart", "checkout", "orders"],
  },
  {
    id: "business-suite",
    name: "Six professional business features",
    recommended: "owner_only",
    readiness:
      "Implementation exists; final acceptance and public activation remain restricted.",
    boundaries: [
      "professional navigation",
      "direct pages",
      "APIs",
      "reminder workers",
    ],
  },
  {
    id: "business-protection",
    name: "No-show protection",
    recommended: "owner_only",
    readiness:
      "Requires business suite access and independent acceptance. Existing records and financial obligations remain protected.",
    boundaries: ["professional workspace", "business API"],
  },
  {
    id: "business-sharing",
    name: "Booking links and QR codes",
    recommended: "owner_only",
    readiness:
      "Requires business suite access and independent acceptance. Existing records and financial obligations remain protected.",
    boundaries: ["professional workspace", "business API"],
  },
  {
    id: "business-contacts",
    name: "Client management",
    recommended: "owner_only",
    readiness:
      "Requires business suite access and independent acceptance. Existing records and financial obligations remain protected.",
    boundaries: ["professional workspace", "business API"],
  },
  {
    id: "business-waiting",
    name: "Waiting lists",
    recommended: "owner_only",
    readiness:
      "Requires business suite access and independent acceptance. Existing records and financial obligations remain protected.",
    boundaries: ["professional workspace", "business API"],
  },
  {
    id: "business-finance",
    name: "Financial management",
    recommended: "owner_only",
    readiness:
      "Requires business suite access and independent acceptance. Existing records and financial obligations remain protected.",
    boundaries: ["professional workspace", "business API"],
  },
  {
    id: "business-analytics",
    name: "Business analytics",
    recommended: "owner_only",
    readiness:
      "Requires business suite access and independent acceptance. Existing records and financial obligations remain protected.",
    boundaries: ["professional workspace", "business API"],
  },
  {
    id: "tattoo-artistry",
    name: "Tattoo artistry",
    recommended: "hidden",
    readiness:
      "Restricted professional specialty. Requires licensing, insurance, hygiene, verification and age checks.",
    boundaries: ["taxonomy", "service listing", "booking"],
  },
  {
    id: "body-piercing",
    name: "Body piercing",
    recommended: "hidden",
    readiness:
      "Restricted professional specialty. Requires licensing, insurance, hygiene, verification and age checks.",
    boundaries: ["taxonomy", "service listing", "booking"],
  },
  {
    id: "google-calendar",
    name: "Google Calendar",
    recommended: "hidden",
    readiness:
      "Cloud configuration, verification and real-account acceptance outstanding.",
    boundaries: ["OAuth", "calendar API", "availability", "sync worker"],
  },
  {
    id: "microsoft-calendar",
    name: "Outlook, Hotmail and Microsoft 365",
    recommended: "hidden",
    readiness:
      "Gated calendar selection deployed. OAuth consent, publisher requirements and live sync acceptance remain outstanding.",
    boundaries: ["OAuth", "calendar selection", "availability", "sync worker"],
  },
  {
    id: "apple-calendar",
    name: "Apple Calendar read-only subscriptions",
    recommended: "owner_only",
    readiness:
      "Read-only, revocable subscription; refresh is controlled by the calendar app. Live acceptance required.",
    boundaries: ["subscription issue", "feed access", "revocation"],
  },
  {
    id: "universal-calendar",
    name: "Universal iCalendar compatibility",
    recommended: "owner_only",
    readiness:
      "Subscription import/export and confirmed appointment downloads require separate acceptance evidence.",
    boundaries: ["feed issue", "feed download", "busy import"],
  },
  {
    id: "instagram",
    name: "Instagram connections and imports",
    recommended: "hidden",
    readiness:
      "Provider approval and acceptance gates remain mandatory; preserve existing authorised published content.",
    boundaries: ["OAuth", "imports", "publication", "workers"],
  },
  {
    id: "tiktok",
    name: "TikTok connections and imports",
    recommended: "hidden",
    readiness:
      "Pending production review must not be restarted; approval and acceptance required.",
    boundaries: ["OAuth", "imports", "publication", "workers"],
  },
  {
    id: "live",
    name: "GLOHAUS LIVE",
    recommended: "public",
    readiness:
      "Preserve current availability and existing eligibility, moderation and provider checks. The Owner can independently hide or pause new broadcasts.",
    boundaries: ["discovery", "room tokens", "broadcast creation", "workers"],
  },
  {
    id: "academy",
    name: "GLOHAUS Academy",
    recommended: "hidden",
    readiness:
      "Approved development scope includes lower-risk beauty training. Curriculum, provider vetting, learner terms, safeguarding and acceptance are not yet evidenced. Higher-risk treatments remain deferred.",
    boundaries: ["courses", "enrolment", "checkout", "learner records"],
  },
  {
    id: "academy-partnerships",
    name: "Academy partnerships",
    recommended: "hidden",
    readiness:
      "Partner onboarding, contractual terms, permission isolation and programme acceptance outstanding; no automatic rewards or new financial commitments.",
    boundaries: [
      "applications",
      "partner dashboard",
      "referrals",
      "programme workers",
    ],
  },
  {
    id: "rewards",
    name: "Referrals, ambassadors and loyalty programmes",
    recommended: "hidden",
    readiness:
      "Preserve existing implementation; financial and contractual activation gates remain closed.",
    boundaries: [
      "enrolment",
      "reward qualification",
      "ledger",
      "payout workers",
    ],
  },
  {
    id: "account-obligations",
    name: "Accounts, appointments, refunds and data rights",
    recommended: "public",
    readiness:
      "Existing authorised obligations must remain accessible regardless of acquisition settings. Normal permissions and business rules always apply.",
    boundaries: [
      "existing bookings",
      "refunds",
      "payout reconciliation",
      "deletion requests",
      "legal notices",
    ],
  },
];
