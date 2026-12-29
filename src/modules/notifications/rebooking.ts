import type { SqlClient } from "@/modules/accounts/repository";
/** Independent kill switch: the business-suite rollout never permits sending. */
export function rebookingAutomationEnabled() {
  return process.env.REBOOKING_AUTOMATION_ENABLED === "true";
}
export async function setRebookingDeliveryGate(db: SqlClient) {
  await db.query("SELECT set_config('app.rebooking_enabled',$1,true)", [
    String(rebookingAutomationEnabled()),
  ]);
}
export function rebookingUnsubscribeText(
  token: string | null | undefined,
  appUrl: string,
) {
  if (!token) return "";
  const url = new URL(
    `/marketing/unsubscribe?token=${encodeURIComponent(token)}`,
    appUrl,
  );
  return `\n\nThis is an optional rebooking reminder. Stop reminders from a professional in your account, or unsubscribe from all marketing: ${url.href}`;
}
