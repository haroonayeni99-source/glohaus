export const dynamic = "force-dynamic";

import Link from "@/components/branded-link";
import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { ProfessionalNavigation } from "@/components/professional-navigation";
import { AccessMessage } from "@/components/access-message";
import { AvailabilityCalendar } from "@/components/availability-calendar";
import { LastMinuteEditor } from "@/components/last-minute-editor";
import type { Service } from "@/modules/professionals/domain";
import { calendarDate } from "@/modules/availability/calendar";
import type { TimeOff, Rule } from "@/modules/availability/domain";
export default async function Availability() {
  const result = await pageAccount("professional");
  if (!result.account)
    return (
      <div className="standalone-message">
        <AccessMessage code={result.error} />
      </div>
    );
  const account = result.account;
  // One authorised transaction avoids repeating pool/role/session setup four times.
  const { rules, services, lastMinuteSlots, blocks } = await withIdentity(
    account.authId,
    async (db) => ({
      rules: (
        await db.query<Rule>(
          'SELECT weekday,start_minute AS "startMinute",end_minute AS "endMinute" FROM beauty.availability_rules WHERE professional_id=$1 ORDER BY weekday',
          [account.professionalId],
        )
      ).rows,
      services: (
        await db.query<Service>(
          "SELECT * FROM beauty.services WHERE professional_id=$1 AND active=true ORDER BY name",
          [account.professionalId],
        )
      ).rows,
      lastMinuteSlots: (
        await db.query<{
          id: string;
          service_id: string;
          starts_at: string;
          ends_at: string;
          caption: string;
          service_name: string;
        }>(
          `SELECT slot.id,slot.service_id,slot.starts_at,slot.ends_at,slot.caption,service.name AS service_name
         FROM beauty.last_minute_slots slot
         JOIN beauty.services service ON service.id=slot.service_id
         WHERE slot.professional_id=$1
           AND slot.status='active'
           AND slot.expires_at>now()
           AND slot.starts_at>now()
         ORDER BY slot.starts_at`,
          [account.professionalId],
        )
      ).rows,
      blocks: (
        await db.query<TimeOff>(
          'SELECT id,starts_at AS "startsAt",ends_at AS "endsAt",label FROM beauty.availability_blocks WHERE professional_id=$1 AND ends_at>now() ORDER BY starts_at LIMIT 100',
          [account.professionalId],
        )
      ).rows,
    }),
  );
  return (
    <div className="pro-app">
      <ProfessionalNavigation
        active="more"
        displayName={account.displayName}
        professionalId={account.professionalId}
      />
      <main id="main" className="pro-main pro-management-page">
        <Link href="/professional" className="pro-back-link">
          ← Home
        </Link>

        <h1>Availability</h1>
        <p>
          <Link href="/professional/connections#calendar">
            Connected calendars &amp; appointment buffers →
          </Link>
        </p>
        <section className="pro-editor-surface">
          <AvailabilityCalendar
            rules={rules}
            today={calendarDate(new Date())}
            blocks={blocks.map((block) => ({
              ...block,
              startsAt: new Date(block.startsAt).toISOString(),
              endsAt: new Date(block.endsAt).toISOString(),
            }))}
          />
        </section>
        <section className="pro-editor-surface">
          <LastMinuteEditor services={services} slots={lastMinuteSlots} />
        </section>
      </main>
    </div>
  );
}
