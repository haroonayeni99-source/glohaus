/** Operator confirmed by the owner on 18 December 2026. No unapproved residential address. */
export const legalIdentity = {
  operator: "Haroon Ayeni",
  tradingName: "GLOHAUS",
  structure: "sole trader",
  email: "glohausuk@gmail.com",
};
export const policyVersion = "2026-12-18";
export const policyDate = "18 December 2026";

/** Exact public notices, never a blanket /legal/* or /professional exemption. */
export const legalPublicPaths = [
  "/privacy",
  "/terms",
  "/legal",
  "/customer-terms",
  "/professional-terms",
  "/marketplace-terms",
  "/refunds",
  "/payments-policy",
  "/community-standards",
  "/complaints",
  "/data-rights",
  "/data-processing",
  "/cookies",
  "/integrations-privacy",
] as const;
