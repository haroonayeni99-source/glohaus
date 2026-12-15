import "server-only";
import type { SqlClient } from "@/modules/accounts/repository";
import { AccessError } from "@/modules/accounts/domain";
import type { z } from "zod";
import type { contactsImportSchema } from "./operations-domain";
export async function contactList(db: SqlClient, pro: string, q = "") {
  return (
    await db.query<{
      id: string;
      name: string;
      email: string;
      phone: string;
      note: string;
      updated_at: string;
      version: number;
      recorded_receipts_pence: string;
    }>(
      "SELECT id,name,email,phone,note,updated_at,version,(SELECT coalesce(sum(r.amount_pence),0)::text FROM beauty.professional_recorded_payments r WHERE r.contact_id=c.id AND r.professional_id=c.professional_id AND NOT EXISTS(SELECT 1 FROM beauty.professional_payment_voids v WHERE v.payment_id=r.id)) AS recorded_receipts_pence FROM beauty.professional_contacts c WHERE professional_id=$1 AND NOT archived AND ($2='' OR strpos(lower(name),lower($2))>0 OR strpos(lower(email),lower($2))>0) ORDER BY name,id LIMIT 10001",
      [pro, q.slice(0, 120)],
    )
  ).rows;
}
export async function importContacts(
  db: SqlClient,
  pro: string,
  input: z.infer<typeof contactsImportSchema>,
) {
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,94))", [
    pro,
  ]);
  const current = Number(
    (
      await db.query<{ n: number }>(
        "SELECT count(*)::integer AS n FROM beauty.professional_contacts WHERE professional_id=$1 AND NOT archived",
        [pro],
      )
    ).rows[0].n,
  );
  if (current + input.contacts.length > 10000)
    throw new AccessError("INVALID_REQUEST", 400);
  let added = 0,
    skipped = 0;
  for (const c of input.contacts) {
    const r = await db.query(
      "INSERT INTO beauty.professional_contacts(id,professional_id,name,email,phone,note) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id",
      [c.id, pro, c.name, c.email, c.phone, c.note],
    );
    if (r.rows.length) added++;
    else skipped++;
  }
  return { added, skipped };
}
export type OperationsSummary = {
  appointments: number;
  completed: number;
  cancelled: number;
  noShows: number;
  completedServiceValuePence: number;
  bookedMinutes: number;
  currentScheduleMinutes: number;
  clients: number;
  returningClients: number;
  futureRebookedClients: number;
  services: {
    service_name: string;
    appointments: number;
    completed_service_value_pence: number;
  }[];
  times: { weekday: number; hour: number; appointments: number }[];
  sources: { channel: string; appointments: number }[];
};
export async function operationsAnalytics(
  db: SqlClient,
  pro: string,
  from: string,
  to: string,
) {
  const summary = (
    await db.query<{ data: OperationsSummary }>(
      `WITH period AS(SELECT * FROM beauty.bookings WHERE professional_id=$1 AND (starts_at AT TIME ZONE 'Europe/London')::date BETWEEN $2::date AND $3::date),qualified AS(SELECT * FROM period WHERE status='completed'),days AS(SELECT generate_series($2::date,$3::date,interval '1 day')::date AS day)
 SELECT jsonb_build_object('appointments',(SELECT count(*) FROM period WHERE status IN('confirmed','completed','no_show')),'completed',(SELECT count(*) FROM qualified),'cancelled',(SELECT count(*) FROM period WHERE status='cancelled'),'noShows',(SELECT count(*) FROM period WHERE status='no_show'),'completedServiceValuePence',(SELECT coalesce(sum(price_pence),0) FROM qualified),'bookedMinutes',(SELECT coalesce(sum(duration_minutes),0) FROM period WHERE status IN('confirmed','completed','no_show')),'currentScheduleMinutes',(SELECT coalesce(sum(a.end_minute-a.start_minute),0) FROM days d JOIN beauty.availability_rules a ON a.professional_id=$1 AND a.weekday=extract(dow FROM d.day)),
 'services',(SELECT coalesce(jsonb_agg(x),'[]'::jsonb) FROM(SELECT service_name,count(*) AS appointments,sum(price_pence) AS completed_service_value_pence FROM qualified GROUP BY service_name ORDER BY sum(price_pence) DESC LIMIT 50)x),
 'times',(SELECT coalesce(jsonb_agg(x),'[]'::jsonb) FROM(SELECT extract(isodow FROM starts_at AT TIME ZONE 'Europe/London') AS weekday,extract(hour FROM starts_at AT TIME ZONE 'Europe/London') AS hour,count(*) AS appointments FROM period WHERE status IN('confirmed','completed','no_show') GROUP BY 1,2 ORDER BY count(*) DESC LIMIT 168)x),
 'clients',(SELECT count(DISTINCT customer_id) FROM qualified),'returningClients',(SELECT count(DISTINCT q.customer_id) FROM qualified q WHERE EXISTS(SELECT 1 FROM beauty.bookings old WHERE old.professional_id=$1 AND old.customer_id=q.customer_id AND old.status='completed' AND old.starts_at<q.starts_at)),
 'futureRebookedClients',(SELECT count(DISTINCT q.customer_id) FROM qualified q WHERE EXISTS(SELECT 1 FROM beauty.bookings future WHERE future.professional_id=$1 AND future.customer_id=q.customer_id AND future.status='confirmed' AND future.starts_at>now())),
 'sources',(SELECT coalesce(jsonb_agg(x),'[]'::jsonb) FROM(SELECT s.channel,count(*) AS appointments FROM beauty.business_booking_sources s JOIN period b ON b.id=s.booking_id WHERE b.status IN('confirmed','completed','no_show') GROUP BY s.channel)x)) AS data`,
      [pro, from, to],
    )
  ).rows[0].data;
  const sources = (
    await db.query<{ booking_id: string; channel: string }>(
      "SELECT s.booking_id,s.channel FROM beauty.business_booking_sources s JOIN beauty.bookings b ON b.id=s.booking_id WHERE s.professional_id=$1 AND (b.starts_at AT TIME ZONE 'Europe/London')::date BETWEEN $2 AND $3",
      [pro, from, to],
    )
  ).rows;
  return { summary, sources };
}

export async function customRetention(
  db: SqlClient,
  pro: string,
  from: string,
  to: string,
) {
  return (
    await db.query<{
      data: {
        clients: number;
        returning: number;
        rebooked: number;
        cohortClients: number;
        cohortReturned: number;
      };
    }>(
      `WITH excluded AS(SELECT (item->>'bookingId')::uuid AS id FROM jsonb_array_elements(beauty.my_booking_dispute_overview()->'disputes') item), qualified AS MATERIALIZED(SELECT b.* FROM beauty.bookings b JOIN beauty.payments p ON p.booking_id=b.id WHERE b.professional_id=$1 AND b.status='completed' AND b.completed_at<=now() AND p.captured_pence>p.refunded_pence AND NOT EXISTS(SELECT 1 FROM excluded d WHERE d.id=b.id)),windowed AS(SELECT * FROM qualified WHERE (completed_at AT TIME ZONE 'Europe/London')::date BETWEEN $2::date AND $3::date),first_visits AS(SELECT customer_id,min(completed_at) AS first_at FROM qualified GROUP BY customer_id),cohort AS(SELECT * FROM first_visits WHERE (first_at AT TIME ZONE 'Europe/London')::date BETWEEN $2::date AND $3::date AND first_at<=now()-interval '30 days') SELECT jsonb_build_object('clients',(SELECT count(DISTINCT customer_id) FROM windowed),'returning',(SELECT count(DISTINCT w.customer_id) FROM windowed w WHERE EXISTS(SELECT 1 FROM qualified old WHERE old.customer_id=w.customer_id AND old.completed_at<w.completed_at)),'rebooked',(SELECT count(DISTINCT w.customer_id) FROM windowed w WHERE EXISTS(SELECT 1 FROM beauty.bookings b WHERE b.professional_id=$1 AND b.customer_id=w.customer_id AND b.status='confirmed' AND b.starts_at>now())),'cohortClients',(SELECT count(*) FROM cohort),'cohortReturned',(SELECT count(*) FROM cohort c WHERE EXISTS(SELECT 1 FROM qualified next WHERE next.customer_id=c.customer_id AND next.completed_at>c.first_at AND next.completed_at<=c.first_at+interval '30 days'))) AS data`,
      [pro, from, to],
    )
  ).rows[0].data;
}
