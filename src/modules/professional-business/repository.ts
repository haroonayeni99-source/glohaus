import "server-only";
import type { SqlClient } from "@/modules/accounts/repository";
import { AccessError } from "@/modules/accounts/domain";
import {
  businessSuiteReady,
  londonDay,
  type noteSchema,
  type expenseSchema,
} from "./domain";
import type { z } from "zod";
export function requireBusinessSuite(pro: string) {
  if (!businessSuiteReady(pro)) throw new AccessError("UNAVAILABLE", 409);
}
export async function knownClient(
  db: SqlClient,
  pro: string,
  customer: string,
) {
  const row = (
    await db.query(
      "SELECT id FROM beauty.bookings WHERE professional_id=$1 AND customer_id=$2 AND status IN('confirmed','completed','cancelled','no_show') LIMIT 1",
      [pro, customer],
    )
  ).rows[0];
  if (!row) throw new AccessError("FORBIDDEN", 403);
}
export async function clientRecord(
  db: SqlClient,
  pro: string,
  customer: string,
) {
  await knownClient(db, pro, customer);
  const notes = (
    await db.query<{ note: string; version: number; updated_at: string }>(
      "SELECT note,version,updated_at FROM beauty.professional_client_notes WHERE professional_id=$1 AND customer_id=$2",
      [pro, customer],
    )
  ).rows[0] || { note: "", version: 0, updated_at: null };
  const history = (
    await db.query<{ history: Record<string, unknown>[] }>(
      "SELECT beauty.my_client_appointment_history($1) AS history",
      [customer],
    )
  ).rows[0].history;
  const spending = (
    await db.query<{
      captured_pence: string;
      refunded_pence: string;
      paid_appointments: number;
    }>(
      "SELECT coalesce(sum(p.captured_pence),0)::text AS captured_pence,coalesce(sum(p.refunded_pence),0)::text AS refunded_pence,count(*) FILTER(WHERE p.captured_pence>0)::integer AS paid_appointments FROM beauty.bookings b JOIN beauty.payments p ON p.booking_id=b.id WHERE b.professional_id=$1 AND b.customer_id=$2",
      [pro, customer],
    )
  ).rows[0];
  const directReceipts = (
    await db.query<{ amount_pence: string }>(
      "SELECT coalesce(sum(r.amount_pence),0)::text AS amount_pence FROM beauty.professional_recorded_payments r JOIN beauty.bookings b ON b.id=r.booking_id WHERE b.professional_id=$1 AND b.customer_id=$2 AND NOT EXISTS(SELECT 1 FROM beauty.professional_payment_voids v WHERE v.payment_id=r.id)",
      [pro, customer],
    )
  ).rows[0];
  return { notes, history, spending, directReceipts };
}
export async function saveClientNote(
  db: SqlClient,
  pro: string,
  customer: string,
  input: z.infer<typeof noteSchema>,
) {
  await knownClient(db, pro, customer);
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,93))", [
    pro + ":" + customer,
  ]);
  const existing = (
    await db.query<{ version: number }>(
      "SELECT version FROM beauty.professional_client_notes WHERE professional_id=$1 AND customer_id=$2 FOR UPDATE",
      [pro, customer],
    )
  ).rows[0];
  if ((existing?.version || 0) !== input.version)
    throw new AccessError("BOOKING_CONFLICT", 409);
  const saved = await db.query(
    "INSERT INTO beauty.professional_client_notes(professional_id,customer_id,note) VALUES($1,$2,$3) ON CONFLICT(professional_id,customer_id) DO UPDATE SET note=excluded.note,version=beauty.professional_client_notes.version+1,updated_at=now() RETURNING version,updated_at",
    [pro, customer, input.note],
  );
  return saved.rows[0];
}
export async function addExpense(
  db: SqlClient,
  pro: string,
  input: z.infer<typeof expenseSchema>,
) {
  if (input.incurredOn > londonDay())
    throw new AccessError("INVALID_REQUEST", 400);
  const r = await db.query(
    "INSERT INTO beauty.professional_expenses(id,professional_id,incurred_on,category,description,amount_pence) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO NOTHING RETURNING id",
    [
      input.id,
      pro,
      input.incurredOn,
      input.category,
      input.description,
      input.amountPence,
    ],
  );
  if (!r.rows.length) {
    const old = (
      await db.query(
        "SELECT id FROM beauty.professional_expenses WHERE id=$1 AND professional_id=$2 AND incurred_on=$3 AND category=$4 AND description=$5 AND amount_pence=$6 AND NOT voided",
        [
          input.id,
          pro,
          input.incurredOn,
          input.category,
          input.description,
          input.amountPence,
        ],
      )
    ).rows[0];
    if (!old) throw new AccessError("INVALID_REQUEST", 409);
  }
  return { id: input.id };
}
export async function businessStatement(
  db: SqlClient,
  pro: string,
  from: string,
  to: string,
) {
  const data = (
    await db.query<{
      data: {
        bookings: Record<string, unknown>[];
        ledger: Record<string, unknown>[];
      };
    }>("SELECT beauty.my_business_statement($1,$2) AS data", [from, to])
  ).rows[0].data;
  const expenses = (
    await db.query(
      "SELECT id,incurred_on,category,description,amount_pence,voided FROM beauty.professional_expenses WHERE professional_id=$1 AND incurred_on BETWEEN $2 AND $3 ORDER BY incurred_on DESC,id LIMIT 10001",
      [pro, from, to],
    )
  ).rows;
  if (expenses.length > 10000) throw new AccessError("INVALID_REQUEST", 400);
  return { ...data, expenses };
}
