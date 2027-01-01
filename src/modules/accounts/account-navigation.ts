export type CustomerAccountLink = {
  label: string;
  description: string;
  href: string;
};

export const customerAccountLinkGroups: Array<{
  title: string;
  hrefs: string[];
}> = [
  {
    title: "Bookings & purchases",
    hrefs: [
      "/account/learning",
      "/account/bookings",
      "/account/rebooking",
      "/waiting-list",
      "/account/reviews",
      "/account/orders",
      "/wallet",
    ],
  },
  {
    title: "Community & ideas",
    hrefs: ["/account/invite", "/feature-votes"],
  },
  {
    title: "Account & settings",
    hrefs: [
      "/account/profile",
      "/security",
      "/notifications",
      "/account/notifications",
      "/install",
    ],
  },
];

export function customerAccountLinkInGroup(
  href: string,
  groupTitle: string,
): boolean {
  return (
    customerAccountLinkGroups.find((group) => group.title === groupTitle)?.hrefs.includes(
      href,
    ) ?? false
  );
}
