import Link from "@/components/branded-link";
import { withAccount } from "@/lib/api-account";
import { RebookingAutomationControls } from "@/components/rebooking-automation-controls";
import {
  requireRebookingControls,
  type ReminderControls,
} from "@/modules/notifications/rebooking-controls";
import { AccessMessage } from "@/components/access-message";
export const dynamic = "force-dynamic";
export default async function Page() {
  const data = await (async () => {
    requireRebookingControls();
    return withAccount(
      "professional",
      async (db) =>
        (
          await db.query<{ data: ReminderControls }>(
            "SELECT beauty.my_rebooking_automation() AS data",
          )
        ).rows[0].data,
    );
  })().catch(() => null);
  if (!data) return <AccessMessage code="FORBIDDEN" />;
  return (
    <main id="main" className="page-shell">
      <Link href="/professional">← Professional hub</Link>
      <h1>Optional rebooking reminders</h1>
      <p>
        Only customers who choose reminders from you are eligible. Pausing stops
        future delivery claims. Service intervals override your default; a
        customer’s longer chosen interval always applies. These reminders do not
        book or charge anyone. A message already being sent cannot be recalled.
      </p>
      <RebookingAutomationControls owner={false} data={data} />
    </main>
  );
}
