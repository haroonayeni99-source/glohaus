import "server-only";
import { isolatedValidationPreview } from "@/lib/preview-auth";
const project = "rqsyakggwmpkqzzogvll";
function databaseTarget(value: string | undefined) {
  try {
    const url = new URL(value ?? "");
    if (!["postgres:", "postgresql:"].includes(url.protocol)) return null;
    return url;
  } catch { return null; }
}
export function academyTestEnvironment() {
  if (process.env.VERCEL_ENV === "production") return false;
  const payment = databaseTarget(process.env.PAYMENT_DATABASE_URL);
  if (!payment) return false;
  if (isolatedValidationPreview())
    return payment.hostname === `db.${project}.supabase.co` ||
      (payment.hostname.endsWith(".pooler.supabase.com") && decodeURIComponent(payment.username).endsWith(`.${project}`));
  const application = databaseTarget(process.env.DATABASE_URL);
  return !process.env.VERCEL && process.env.ACADEMY_LOCAL_VALIDATION === "true" &&
    !!application && ["localhost", "127.0.0.1", "[::1]"].includes(application.hostname) &&
    payment.hostname === application.hostname && payment.port === application.port && payment.pathname === application.pathname;
}
