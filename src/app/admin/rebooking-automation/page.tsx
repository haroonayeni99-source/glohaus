import Link from "@/components/branded-link";
import { withOwner } from "@/modules/admin/repository";
import { RebookingAutomationControls } from "@/components/rebooking-automation-controls";
import {
  requireRebookingControls,
  type ReminderControls,
} from "@/modules/notifications/rebooking-controls";
import { rebookingAutomationEnabled } from "@/modules/notifications/rebooking";
import { AccessMessage } from "@/components/access-message";
export const dynamic = "force-dynamic";
export default async function Page() {
  const data = await (async () => {
    requireRebookingControls();
    return withOwner(
      async (db) =>
        (
          await db.query<{ data: ReminderControls }>(
            "SELECT beauty.owner_rebooking_automation() AS data",
          )
        ).rows[0].data,
    );
  })().catch(() => null);
  if (!data) return <AccessMessage code="FORBIDDEN" />;
  return (
    <main id="main" className="page-shell">
      <Link href="/admin">← Owner dashboard</Link>
      <h1>Optional rebooking reminders</h1>
      <p>
        {rebookingAutomationEnabled() && data.enabled
          ? "Automatic delivery is enabled for eligible, consented visits."
          : "Automatic delivery remains disabled. Saving settings does not activate delivery."}
      </p>
      <p>
        Caps reserve reminders conservatively. Customer consent, professional
        pause and eligible completed visits remain required. Reminders never
        book or charge a customer.
      </p>
      <RebookingAutomationControls owner data={data} />
    </main>
  );
}
