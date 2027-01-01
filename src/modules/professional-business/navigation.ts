export type WorkspaceLink = { label: string; href: string };
export function professionalSections(suite: boolean, ownerPreview = false) {
  return [
    { label: "Home", href: "/professional", children: [] },
    {
      label: "Bookings",
      href: "/professional/bookings",
      children: [
        { label: "Availability", href: "/professional/availability" },
        { label: "Booking policies", href: "/professional/policies" },
        ...(suite
          ? [
              { label: "Waiting list", href: "/professional/business/waiting" },
              {
                label: "No-show protection",
                href: "/professional/business/protection",
              },
              {
                label: "Booking links",
                href: "/professional/business/sharing",
              },
            ]
          : []),
      ],
    },
    {
      label: "Clients",
      href: "/professional/clients",
      children: [
        { label: "Messages", href: "/messages?view=professional" },
        { label: "Reviews", href: "/professional/reviews" },
        ...(suite
          ? [
              {
                label: "Contacts & imports",
                href: "/professional/business/contacts",
              },
            ]
          : []),
      ],
    },
    {
      label: "Services",
      href: "/professional/services",
      children: [
        { label: "Service & product links", href: "/professional/bundles" },
        { label: "Seller Hub", href: "/professional/seller-hub" },
        { label: "Products", href: "/professional/products" },
        { label: "Orders", href: "/professional/orders" },
      ],
    },
    {
      label: "Portfolio",
      href: "/professional/portfolio",
      children: [
        { label: "Posts", href: "/professional/posts" },
        { label: "LIVE", href: "/professional/live" },
        {
          label: "Social connections",
          href: "/professional/connections#social",
        },
      ],
    },
    {
      label: "Finances",
      href: suite ? "/professional/business/finance" : "/professional/wallet",
      children: [
        { label: "Wallet & payouts", href: "/professional/wallet" },
        { label: "Commission", href: "/professional/commission" },
        ...(suite
          ? [
              {
                label: "Payment records",
                href: "/professional/business/settlements",
              },
              { label: "Expenses", href: "/professional/business#finance" },
              { label: "Statements", href: "/professional/business/reports" },
            ]
          : []),
      ],
    },
    {
      label: "Analytics",
      href: suite
        ? "/professional/business/analytics"
        : ownerPreview
          ? "/professional/analytics-preview"
          : "/professional/performance",
      children: [
        { label: "Business performance", href: "/professional/performance" },
        {
          label: "Referrals",
          href: "/professional/performance#referrals",
        },
      ],
    },
    {
      label: "Settings",
      href: "/professional/settings",
      children: [
        { label: "Business profile", href: "/professional/profile" },
        { label: "Verification", href: "/professional/profile#verification" },
        { label: "Connected accounts", href: "/professional/connections" },
        {
          label: "Notification preferences",
          href: "/professional/settings/notifications",
        },
        { label: "Plans & fees", href: "/professional/plans" },
        { label: "Setup", href: "/professional/setup" },
        { label: "Account security", href: "/security" },
        ...(suite
          ? [{ label: "Business guide", href: "/professional/business" }]
          : []),
        { label: "Launch support", href: "/professional/launch" },
        { label: "Feedback", href: "/feature-votes?view=professional" },
      ],
    },
  ] satisfies { label: string; href: string; children: WorkspaceLink[] }[];
}
export function sectionForPath(
  path: string,
  suite = true,
  ownerPreview = false,
) {
  const sections = professionalSections(suite, ownerPreview);
  if (path.startsWith("/account/bookings")) return sections[1];
  if (
    path.startsWith("/professional/business/controls") ||
    path.startsWith("/professional/business/protection") ||
    path.startsWith("/professional/business/sharing") ||
    path.startsWith("/professional/business/waiting")
  )
    return sections[1];
  if (path.startsWith("/professional/business/contacts")) return sections[2];
  if (
    path.startsWith("/professional/business/settlements") ||
    path.startsWith("/professional/business/reports") ||
    path === "/professional/business"
  )
    return sections[5];
  return (
    sections
      .flatMap((s) =>
        [s.href, ...s.children.map((c) => c.href)].map((h) => ({
          s,
          h: h.split(/[?#]/)[0],
        })),
      )
      .filter((x) => x.h !== "/professional" && path.startsWith(x.h))
      .sort((a, b) => b.h.length - a.h.length)[0]?.s ||
    (path === "/professional" ? sections[0] : sections[7])
  );
}
