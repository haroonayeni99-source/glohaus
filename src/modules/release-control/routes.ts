export function providerFeature(provider: string) {
  switch (provider) {
    case "google":
      return "google-calendar";
    case "outlook":
      return "microsoft-calendar";
    case "ics":
      return "universal-calendar";
    case "instagram":
    case "tiktok":
      return provider;
    default:
      return "unknown";
  }
}
export function featureChain(feature: string) {
  if (feature.startsWith("business-") && feature !== "business-suite")
    return ["business-suite", feature];
  if (feature === "academy-partnerships") return ["academy", feature];
  return [feature];
}
// Only acquisition paths belong here. Mixed endpoints check the parsed action
// separately, so exits, refunds and existing customer records remain usable.
export function acquisitionFeatures(
  pathname: string,
  method = "GET",
): string[] {
  const path = decodeURIComponent(pathname.split(/[?#]/)[0]).replace(
    /\/+$/,
    "",
  );
  const p = path.replace(/^\/api\/v1\//, "/");
  if (p === "/cart" && method === "DELETE") return [];
  if (/^\/(shop|cart)(\/|$)/.test(p)) return ["marketplace-products"];
  if (
    /^\/(explore|p|availability)(\/|$)/.test(p) ||
    (p === "/bookings" && method === "POST")
  )
    return ["marketplace-services"];
  if (
    /^\/live(\/|$)/.test(p) ||
    p === "/professional/live/start" ||
    p === "/professional/live"
  )
    return ["live"];
  if (p === "/waiting-list" && method === "POST")
    return ["marketplace-services", ...featureChain("business-waiting")];
  if (p === "/professional/referrals" || p === "/account/invite")
    return ["rewards"];
  // The legacy alias only redirects to the authenticated professional intake.
  // The destination enforces training eligibility, browsing, and workspace access;
  // it must not inherit the unrelated operational enrolment/checkout switch.
  if (path === "/academy/train" && (method === "GET" || method === "HEAD"))
    return [];
  if (path === "/academies") return featureChain("academy-partnerships");
  if (
    path === "/academy" ||
    /^\/academy\/(courses|trainers|train)(\/|$)/.test(path)
  )
    return ["academy"];
  const provider = p.match(
    /^\/professional\/connections\/([^/]+)\/(callback|calendars)$/,
  );
  if (provider) return [providerFeature(provider[1])];
  if (p === "/professional/business") return ["business-suite"];
  const section = p.match(/^\/professional\/business\/([^/]+)/)?.[1];
  if (section) {
    switch (section) {
      case "protection":
      case "controls":
        return featureChain("business-protection");
      case "booking-qr":
      case "sharing":
        return featureChain("business-sharing");
      case "contacts":
        return featureChain("business-contacts");
      case "waiting":
        return featureChain("business-waiting");
      case "expenses":
      case "finance":
        return featureChain("business-finance");
      case "reports":
      case "analytics":
        return featureChain("business-analytics");
      case "booking-record":
      case "settlements":
      case "statement":
        return [];
      default:
        return ["business-suite"];
    }
  }
  return [];
}

/** Public discovery pages enforce the independent browsing policy on the server.
 * Never treat management, enrolment, account records or API writes as browsing. */
export function academyBrowsingPath(pathname: string, method: string) {
  if (method !== "GET" && method !== "HEAD") return false;
  const path = decodeURIComponent(pathname.split(/[?#]/)[0]).replace(
    /\/+$/,
    "",
  );
  return (
    path === "/academy" || path === "/academies" || /^\/academy\/(courses|trainers)\/[^/]+$/.test(path)
  );
}
