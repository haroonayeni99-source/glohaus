import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
import { enrolAccount, type SqlClient } from "@/modules/accounts/repository";
import { updateProfile, saveService } from "@/modules/professionals/repository";
import { saveSchedule } from "@/modules/availability/repository";
import {
  clientRecord,
  saveClientNote,
  addExpense,
  businessStatement,
} from "@/modules/professional-business/repository";
import {
  contactList,
  importContacts,
  operationsAnalytics,
  customRetention,
} from "@/modules/professional-business/operations-repository";
import { businessReport } from "@/modules/professional-business/reports";
const db = await createTestDatabase();
let pro: string,
  otherPro: string,
  customer: string,
  otherCustomer: string,
  service: string;
const start = new Date(Date.now() + 7 * 86400000);
start.setUTCHours(12, 0, 0, 0);
const at = start.toISOString(),
  day = at.slice(0, 10);
async function as<T>(
  tx: SqlClient,
  auth: string,
  work: () => Promise<T>,
  role = "beauty_app",
) {
  await tx.query("SAVEPOINT caller");
  await tx.query(`SET LOCAL ROLE ${role}`);
  await tx.query("SELECT set_config('app.auth_id',$1,true)", [auth]);
  try {
    const result = await work();
    await tx.query("RESET ROLE");
    await tx.query("RELEASE SAVEPOINT caller");
    return result;
  } catch (error) {
    await tx.query("ROLLBACK TO SAVEPOINT caller");
    await tx.query("RESET ROLE");
    await tx.query("RELEASE SAVEPOINT caller");
    throw error;
  }
}
async function fixture(work: (tx: SqlClient) => Promise<void>) {
  try {
    await db.transaction(async (tx) => {
      await work(tx);
      throw Error("FIXTURE_ROLLBACK");
    });
  } catch (error) {
    if (!(error instanceof Error && error.message === "FIXTURE_ROLLBACK"))
      throw error;
  }
}
async function booking(tx: SqlClient, status = "confirmed", actor = customer) {
  const auth = actor === customer ? "suite-customer" : "suite-other-customer";
  const id = await as(
    tx,
    auth,
    async () =>
      (
        await tx.query<{ data: { id: string } }>(
          "SELECT beauty.reserve_booking($1,$2,beauty.public_service_policy($1)->>'token',true) AS data",
          [service, at],
        )
      ).rows[0].data.id,
  );
  if (status !== "payment_pending")
    await tx.query("UPDATE beauty.bookings SET status=$2 WHERE id=$1", [
      id,
      status,
    ]);
  return id;
}
beforeAll(async () => {
  await applyTestMigrations(db);
  await db.query("UPDATE beauty.business_suite_rollout SET enabled=true");
  for (const auth of [
    "suite-pro",
    "suite-other-pro",
    "suite-customer",
    "suite-other-customer",
  ]) {
    await db.transaction(async (tx) => {
      await tx.query("SET LOCAL ROLE beauty_app");
      await tx.query("SELECT set_config('app.auth_id',$1,true)", [auth]);
      const a = await enrolAccount(
        tx,
        {
          authId: auth,
          email: auth + "@example.test",
          displayName: auth,
          secondFactorAge: null,
        },
        auth.includes("pro") ? "professional" : "customer",
      );
      if (auth === "suite-pro") pro = a.professionalId!;
      if (auth === "suite-other-pro") otherPro = a.professionalId!;
      if (auth === "suite-customer") customer = a.id;
      if (auth === "suite-other-customer") otherCustomer = a.id;
    });
  }
  await db.transaction(async (tx) => {
    await tx.query("SET LOCAL ROLE beauty_app");
    await tx.query("SELECT set_config('app.auth_id','suite-pro',true)");
    await updateProfile(tx, pro, {
      slug: "suite-test-studio",
      businessName: "Suite test studio",
      bio: "Fictional isolated validation profile.",
      city: "London",
      category: "Nails",
      publicationStatus: "published",
    });
    service = (
      await saveService(tx, pro, {
        name: "Manicure",
        description: "",
        durationMinutes: 60,
        pricePence: 4500,
        depositPence: 1500,
        active: true,
      })
    ).id as string;
    await saveSchedule(
      tx,
      pro,
      Array.from({ length: 7 }, (_, weekday) => ({
        weekday,
        startMinute: 480,
        endMinute: 1200,
      })),
    );
  });
  await db.query(
    "INSERT INTO beauty.professional_payment_accounts(professional_id,stripe_account_id) VALUES($1,'acct_suite_fixture')",
    [pro],
  );
  await db.transaction(async (tx) => {
    await tx.query("SET LOCAL ROLE beauty_payment_worker");
    await tx.query(
      "SELECT beauty.sync_connect_account('acct_suite_fixture',true)",
    );
    await tx.query(
      "SELECT beauty.sync_connect_verification('acct_suite_fixture',true)",
    );
  });
});
afterAll(() => db.close());
describe("private client records", () => {
  it("saves notes only for an existing professional/client relationship and detects concurrent edits", () =>
    fixture(async (tx) => {
      await booking(tx);
      await as(tx, "suite-pro", () =>
        saveClientNote(tx, pro, customer, {
          note: "Prefers a quiet appointment",
          version: 0,
        }),
      );
      expect(
        await as(tx, "suite-pro", () => clientRecord(tx, pro, customer)),
      ).toMatchObject({
        notes: { note: "Prefers a quiet appointment", version: 1 },
        history: [
          {
            service_name: "Manicure",
            status: "confirmed",
            consultation_done: false,
            patch_test_done: false,
          },
        ],
      });
      await expect(
        as(tx, "suite-pro", () =>
          saveClientNote(tx, pro, customer, { note: "stale edit", version: 0 }),
        ),
      ).rejects.toThrow("BOOKING_CONFLICT");
      await expect(
        as(tx, "suite-other-pro", () => clientRecord(tx, otherPro, customer)),
      ).rejects.toThrow("FORBIDDEN");
      await expect(
        as(tx, "suite-pro", () =>
          saveClientNote(tx, pro, otherCustomer, {
            note: "unknown",
            version: 0,
          }),
        ),
      ).rejects.toThrow("FORBIDDEN");
      expect(
        (
          await as(tx, "suite-customer", () =>
            tx.query("SELECT * FROM beauty.professional_client_notes"),
          )
        ).rows,
      ).toEqual([]);
      expect(
        (
          await as(tx, "suite-other-pro", () =>
            tx.query("SELECT * FROM beauty.professional_client_notes"),
          )
        ).rows,
      ).toEqual([]);
    }));
  it("does not broaden direct access to private preparation or policy tables", () =>
    fixture(async (tx) => {
      await expect(
        as(tx, "suite-pro", () =>
          tx.query("SELECT * FROM beauty.booking_preparation"),
        ),
      ).rejects.toThrow("permission denied");
      await expect(
        as(tx, "suite-customer", () =>
          tx.query("SELECT beauty.my_booking_evidence($1)", [
            "11111111-1111-4111-8111-111111111111",
          ]),
        ),
      ).rejects.toThrow("FORBIDDEN");
    }));
});
describe("financial records", () => {
  it("records expenses idempotently, isolates ownership and preserves voided records", () =>
    fixture(async (tx) => {
      const expense = {
        id: "11111111-1111-4111-8111-111111111111",
        incurredOn: new Date().toISOString().slice(0, 10),
        category: "supplies" as const,
        description: "Fixture materials",
        amountPence: 1234,
      };
      await as(tx, "suite-pro", () => addExpense(tx, pro, expense));
      await as(tx, "suite-pro", () => addExpense(tx, pro, expense));
      expect(
        (
          await as(tx, "suite-pro", () =>
            tx.query("SELECT * FROM beauty.professional_expenses"),
          )
        ).rows,
      ).toHaveLength(1);
      expect(
        (
          await as(tx, "suite-other-pro", () =>
            tx.query("SELECT * FROM beauty.professional_expenses"),
          )
        ).rows,
      ).toHaveLength(0);
      await expect(
        as(tx, "suite-other-pro", () => addExpense(tx, otherPro, expense)),
      ).rejects.toThrow("INVALID_REQUEST");
      await as(tx, "suite-pro", () =>
        tx.query(
          "UPDATE beauty.professional_expenses SET voided=true WHERE id=$1",
          [expense.id],
        ),
      );
      expect(
        (
          await as(tx, "suite-pro", () =>
            tx.query("SELECT voided FROM beauty.professional_expenses"),
          )
        ).rows,
      ).toEqual([{ voided: true }]);
      await expect(
        as(tx, "suite-pro", () =>
          tx.query("DELETE FROM beauty.professional_expenses"),
        ),
      ).rejects.toThrow("permission denied");
    }));
  it("exports actual captures and refunds without disclosing customers or another professional's records", () =>
    fixture(async (tx) => {
      const id = await booking(tx);
      await tx.query(
        "INSERT INTO beauty.payments(booking_id,captured_pence,refunded_pence,status) VALUES($1,4500,400,'partially_refunded') ON CONFLICT(booking_id) DO UPDATE SET captured_pence=4500,refunded_pence=400,status='partially_refunded'",
        [id],
      );
      const data = await as(tx, "suite-pro", () =>
        businessStatement(tx, pro, day, day),
      );
      expect(data.bookings).toMatchObject([
        {
          id,
          capturedPence: 4500,
          refundedPence: 400,
          serviceValuePence: 4500,
        },
      ]);
      expect(JSON.stringify(data)).not.toContain("Private client");
      expect(
        (
          await as(tx, "suite-other-pro", () =>
            businessStatement(tx, otherPro, day, day),
          )
        ).bookings,
      ).toEqual([]);
      await expect(
        as(tx, "suite-customer", () =>
          tx.query("SELECT beauty.my_business_statement($1,$2)", [day, day]),
        ),
      ).rejects.toThrow("FORBIDDEN");
    }));
});
describe("cancellation waiting lists", () => {
  async function join(tx: SqlClient, auth = "suite-other-customer") {
    return as(
      tx,
      auth,
      async () =>
        (
          await tx.query<{ id: string }>(
            "SELECT beauty.join_waitlist($1,$2,$3,0,1440) AS id",
            [service, day, day],
          )
        ).rows[0].id,
    );
  }
  async function offers(tx: SqlClient) {
    return as(
      tx,
      "",
      async () =>
        (
          await tx.query<{ n: number }>(
            "SELECT beauty.prepare_waitlist_offers(10,NULL) AS n",
          )
        ).rows[0].n,
      "beauty_payment_worker",
    );
  }
  async function queuedOffer(tx: SqlClient) {
    const request = await join(tx);
    await tx.query(
      "INSERT INTO beauty.notification_preferences(user_id,category,email,push) VALUES($1,'reminders',true,true)",
      [otherCustomer],
    );
    await tx.query(
      "INSERT INTO beauty.push_subscriptions(user_id,endpoint,p256dh,auth,label) VALUES($1,'https://fcm.googleapis.com/fcm/send/suite-fixture',repeat('a',87),repeat('b',22),'Fictional QA device')",
      [otherCustomer],
    );
    const id = await booking(tx);
    await tx.query(
      "UPDATE beauty.bookings SET status='cancelled' WHERE id=$1",
      [id],
    );
    expect(await offers(tx)).toBe(1);
    const mail = (
      await tx.query<{ id: string }>(
        "SELECT n.id FROM beauty.notification_outbox n JOIN beauty.in_app_notifications i ON i.id=n.notification_id WHERE i.kind='waitlist_available' AND n.recipient_user_id=$1",
        [otherCustomer],
      )
    ).rows[0];
    expect(mail).toBeDefined();
    const push = (
      await tx.query<{ id: string }>(
        "SELECT d.id FROM beauty.push_deliveries d JOIN beauty.in_app_notifications i ON i.id=d.notification_id WHERE i.kind='waitlist_available' AND i.user_id=$1",
        [otherCustomer],
      )
    ).rows[0].id;
    return { request, mail: mail.id, push };
  }
  async function claimAlerts(tx: SqlClient) {
    return as(
      tx,
      "",
      async () =>
        (
          await tx.query<{ id: string }>(
            "SELECT * FROM beauty.claim_professional_alert_emails()",
          )
        ).rows,
      "beauty_payment_worker",
    );
  }
  async function claimPush(tx: SqlClient) {
    return as(
      tx,
      "",
      async () =>
        (
          await tx.query<{ id: string }>(
            "SELECT * FROM beauty.claim_push_deliveries()",
          )
        ).rows,
      "beauty_payment_worker",
    );
  }
  it("claims current waiting-list email and push once without widening browser permissions", () =>
    fixture(async (tx) => {
      const { mail, push } = await queuedOffer(tx);
      expect((await claimPush(tx)).some((row) => row.id === push)).toBe(true);
      expect((await claimPush(tx)).some((row) => row.id === push)).toBe(false);
      expect((await claimAlerts(tx)).some((row) => row.id === mail)).toBe(true);
      expect((await claimAlerts(tx)).some((row) => row.id === mail)).toBe(
        false,
      );
      expect(
        (
          await tx.query(
            "SELECT has_function_privilege('anon','beauty.waitlist_notice_current(uuid)','EXECUTE') AS anon,has_function_privilege('authenticated','beauty.waitlist_notice_current(uuid)','EXECUTE') AS browser,has_function_privilege('beauty_app','beauty.waitlist_notice_current(uuid)','EXECUTE') AS app",
          )
        ).rows[0],
      ).toEqual({ anon: false, browser: false, app: false });
    }));
  for (const state of [
    "expired",
    "fulfilled",
    "withdrawn",
    "blocked",
    "unpublished",
    "disabled",
  ] as const) {
    it(`suppresses queued waiting-list email and push after its offer becomes ${state}`, () =>
      fixture(async (tx) => {
        const { request, mail, push } = await queuedOffer(tx);
        if (state === "expired")
          await tx.query(
            "UPDATE beauty.waitlist_offers SET expires_at=now()-interval '1 second'",
          );
        else if (state === "blocked")
          await tx.query(
            "INSERT INTO beauty.professional_client_blocks(professional_id,customer_id,blocked) VALUES($1,$2,true)",
            [pro, otherCustomer],
          );
        else if (state === "unpublished")
          await tx.query(
            "UPDATE beauty.services SET publication_status='draft' WHERE id=$1",
            [service],
          );
        else if (state === "disabled")
          await tx.query(
            "UPDATE beauty.business_suite_rollout SET enabled=false,test_professionals='{}'::uuid[]",
          );
        else
          await tx.query(
            "UPDATE beauty.waitlist_requests SET status=$2 WHERE id=$1",
            [request, state],
          );
        expect((await claimAlerts(tx)).some((row) => row.id === mail)).toBe(
          false,
        );
        expect(
          (
            await tx.query(
              "SELECT delivery_status,last_error,attempts FROM beauty.notification_outbox WHERE id=$1",
              [mail],
            )
          ).rows[0],
        ).toEqual({
          delivery_status: "suppressed",
          last_error: "WAITLIST_OFFER_NO_LONGER_CURRENT",
          attempts: 0,
        });
        expect((await claimPush(tx)).some((row) => row.id === push)).toBe(
          false,
        );
        expect(
          (
            await tx.query(
              "SELECT status,last_error,attempts FROM beauty.push_deliveries WHERE id=$1",
              [push],
            )
          ).rows[0],
        ).toEqual({
          status: "skipped",
          last_error: "WAITLIST_OFFER_NO_LONGER_CURRENT",
          attempts: 0,
        });
      }));
  }
  it("keeps unrelated professional alerts eligible for delivery", () =>
    fixture(async (tx) => {
      const notice = (
        await tx.query<{ id: string }>(
          "INSERT INTO beauty.in_app_notifications(user_id,kind,title,body,href,event_key) SELECT user_id,'customer_message','Existing message notice','Existing alert body','/professional/tools','suite-existing-alert' FROM beauty.professional_profiles WHERE id=$1 RETURNING id",
          [otherPro],
        )
      ).rows[0].id;
      const mail = (
        await tx.query<{ id: string }>(
          "WITH queued AS (INSERT INTO beauty.notification_outbox(kind,recipient_user_id,notification_id,event_reference) SELECT 'professional_alert',user_id,$2::uuid,$2::uuid::text FROM beauty.professional_profiles WHERE id=$1 ON CONFLICT DO NOTHING RETURNING id) SELECT id FROM queued UNION ALL SELECT id FROM beauty.notification_outbox WHERE notification_id=$2::uuid LIMIT 1",
          [otherPro, notice],
        )
      ).rows[0].id;
      expect((await claimAlerts(tx)).some((row) => row.id === mail)).toBe(true);
      await tx.query(
        "INSERT INTO beauty.notification_preferences(user_id,category,email,push) SELECT user_id,'messages',true,true FROM beauty.professional_profiles WHERE id=$1",
        [otherPro],
      );
      const sub = (
        await tx.query<{ id: string }>(
          "INSERT INTO beauty.push_subscriptions(user_id,endpoint,p256dh,auth,label) SELECT user_id,'https://fcm.googleapis.com/fcm/send/suite-existing',repeat('a',87),repeat('b',22),'Fictional QA device' FROM beauty.professional_profiles WHERE id=$1 RETURNING id",
          [otherPro],
        )
      ).rows[0].id;
      const push = (
        await tx.query<{ id: string }>(
          "INSERT INTO beauty.push_deliveries(notification_id,subscription_id) VALUES($1,$2) RETURNING id",
          [notice, sub],
        )
      ).rows[0].id;
      expect((await claimPush(tx)).some((row) => row.id === push)).toBe(true);
    }));
  it("matches a cancellation once, respects ownership, creates retryable alerts and keeps checkout separate", () =>
    fixture(async (tx) => {
      const request = await join(tx);
      const id = await booking(tx);
      await tx.query(
        "UPDATE beauty.bookings SET status='cancelled' WHERE id=$1",
        [id],
      );
      expect(await offers(tx)).toBe(1);
      expect(await offers(tx)).toBe(0);
      expect(
        (
          await as(tx, "suite-other-customer", () =>
            tx.query("SELECT * FROM beauty.waitlist_offers"),
          )
        ).rows,
      ).toHaveLength(1);
      expect(
        (
          await as(tx, "suite-customer", () =>
            tx.query("SELECT * FROM beauty.waitlist_offers"),
          )
        ).rows,
      ).toHaveLength(0);
      expect(
        (
          await tx.query(
            "SELECT captured_pence FROM beauty.payments WHERE booking_id=$1",
            [id],
          )
        ).rows,
      ).toEqual([{ captured_pence: 0 }]);
      const notifications = (
        await as(tx, "suite-other-customer", () =>
          tx.query(
            "SELECT kind FROM beauty.in_app_notifications WHERE kind='waitlist_available'",
          ),
        )
      ).rows;
      expect(notifications).toEqual([{ kind: "waitlist_available" }]);
      await expect(
        as(tx, "suite-customer", () =>
          tx.query("SELECT beauty.withdraw_waitlist($1)", [request]),
        ),
      ).rejects.toThrow("FORBIDDEN");
      await as(tx, "suite-other-customer", () =>
        tx.query("SELECT beauty.withdraw_waitlist($1)", [request]),
      );
    }));
  it("never alerts withdrawn or blocked clients and honours test-professional gates", () =>
    fixture(async (tx) => {
      const request = await join(tx);
      await as(tx, "suite-other-customer", () =>
        tx.query("SELECT beauty.withdraw_waitlist($1)", [request]),
      );
      const id = await booking(tx);
      await tx.query(
        "UPDATE beauty.bookings SET status='cancelled' WHERE id=$1",
        [id],
      );
      expect(await offers(tx)).toBe(0);
      await join(tx);
      await tx.query(
        "UPDATE beauty.waitlist_opportunities SET processed_at=NULL",
      );
      await tx.query(
        "INSERT INTO beauty.professional_client_blocks(professional_id,customer_id,blocked) VALUES($1,$2,true)",
        [pro, otherCustomer],
      );
      expect(await offers(tx)).toBe(0);
      await tx.query(
        "UPDATE beauty.waitlist_opportunities SET processed_at=NULL",
      );
      expect(
        (
          await as(
            tx,
            "",
            () =>
              tx.query<{ n: number }>(
                "SELECT beauty.prepare_waitlist_offers(10,$1::uuid[]) AS n",
                [[otherPro]],
              ),
            "beauty_payment_worker",
          )
        ).rows[0].n,
      ).toBe(0);
    }));
  it("keeps slot conflicts, customer restrictions and duplicate signup protection in force", () =>
    fixture(async (tx) => {
      const first = await join(tx),
        again = await join(tx);
      expect(again).toBe(first);
      const id = await booking(tx);
      await tx.query(
        "UPDATE beauty.bookings SET status='cancelled' WHERE id=$1",
        [id],
      );
      await booking(tx);
      expect(await offers(tx)).toBe(0);
      await expect(
        as(tx, "suite-other-customer", () =>
          tx.query("SELECT beauty.join_waitlist($1,$2,$3,0,1440)", [
            service,
            "2020-01-01",
            day,
          ]),
        ),
      ).rejects.toThrow("INVALID_REQUEST");
      await expect(
        as(tx, "suite-customer", () =>
          tx.query(
            "INSERT INTO beauty.waitlist_requests(customer_id,professional_id,service_id,customer_name,from_date,until_date) VALUES($1,$2,$3,'spoof',$4,$4)",
            [otherCustomer, pro, service, day],
          ),
        ),
      ).rejects.toThrow("permission denied");
    }));
});

describe("business operations privacy and reporting", () => {
  it("keeps imported contacts private and retries idempotent without overwriting notes", () =>
    fixture(async (tx) => {
      const input = {
        lawfulBasisConfirmed: true as const,
        contacts: [
          {
            id: crypto.randomUUID(),
            name: "Isolated contact",
            email: "fixture@example.test",
            phone: "",
            note: "Private original",
          },
        ],
      };
      await as(tx, "suite-pro", async () => {
        expect((await importContacts(tx, pro, input)).added).toBe(1);
        expect((await importContacts(tx, pro, input)).skipped).toBe(1);
        expect((await contactList(tx, pro))[0].note).toBe("Private original");
      });
      await as(tx, "suite-other-pro", async () => {
        expect(await contactList(tx, pro)).toHaveLength(0);
        expect(
          (
            await tx.query(
              "UPDATE beauty.professional_contacts SET note=$1 WHERE id=$2 RETURNING id",
              ["Other", input.contacts[0].id],
            )
          ).rows,
        ).toHaveLength(0);
      });
      await as(tx, "suite-customer", async () =>
        expect(await contactList(tx, pro)).toHaveLength(0),
      );
    }));
  it("runs custom financial and analytics reads under the actual restricted professional role", () =>
    fixture(async (tx) => {
      await booking(tx, "completed");
      await as(tx, "suite-pro", async () => {
        const result = await businessReport(tx, pro, day, day);
        expect(Number(result.summary.completed)).toBe(1);
        expect(result.summary.capturedPence).toBe(0);
        expect(Number(result.retention.clients)).toBe(0);
        expect(result.months).toHaveLength(1);
      });
      await as(tx, "suite-other-pro", async () => {
        expect(
          Number(
            (await operationsAnalytics(tx, otherPro, day, day)).summary
              .completed,
          ),
        ).toBe(0);
        expect(
          Number((await customRetention(tx, otherPro, day, day)).clients),
        ).toBe(0);
      });
    }));
  it("requires a completed visit for reminder opt-in and prevents professional opt-in for a client", () =>
    fixture(async (tx) => {
      await expect(
        as(tx, "suite-customer", () =>
          tx.query("SELECT beauty.set_my_rebooking_preference($1,true,28)", [
            pro,
          ]),
        ),
      ).rejects.toThrow();
      const id = await booking(tx, "completed");
      await tx.query(
        "UPDATE beauty.bookings SET completed_at=now()-interval '35 days' WHERE id=$1",
        [id],
      );
      await as(tx, "suite-customer", () =>
        tx.query("SELECT beauty.set_my_rebooking_preference($1,true,28)", [
          pro,
        ]),
      );
      await expect(
        as(tx, "suite-pro", () =>
          tx.query("SELECT beauty.set_my_rebooking_preference($1,true,28)", [
            pro,
          ]),
        ),
      ).rejects.toThrow();
      await as(tx, "suite-other-customer", async () =>
        expect(
          (
            await tx.query(
              "SELECT * FROM beauty.customer_rebooking_preferences",
            )
          ).rows,
        ).toHaveLength(0),
      );
      const first = await as(
        tx,
        "",
        () =>
          tx.query<{ n: number }>(
            "SELECT beauty.prepare_rebooking_reminders(20,NULL) AS n",
          ),
        "beauty_payment_worker",
      );
      expect(Number(first.rows[0].n)).toBe(1);
      const second = await as(
        tx,
        "",
        () =>
          tx.query<{ n: number }>(
            "SELECT beauty.prepare_rebooking_reminders(20,NULL) AS n",
          ),
        "beauty_payment_worker",
      );
      expect(Number(second.rows[0].n)).toBe(0);
      const notice = (
        await tx.query<{ id: string }>(
          "SELECT id FROM beauty.in_app_notifications WHERE event_key LIKE 'rebooking:%'",
        )
      ).rows[0].id;
      await tx.query("UPDATE beauty.business_suite_rollout SET enabled=false");
      expect(
        (
          await tx.query<{ current: boolean }>(
            "SELECT beauty.waitlist_notice_current($1) AS current",
            [notice],
          )
        ).rows[0].current,
      ).toBe(false);
      await as(tx, "suite-customer", () =>
        tx.query("SELECT beauty.set_my_rebooking_preference($1,false,28)", [
          pro,
        ]),
      );
      expect(
        (
          await tx.query<{ current: boolean }>(
            "SELECT beauty.waitlist_notice_current($1) AS current",
            [notice],
          )
        ).rows[0].current,
      ).toBe(false);
      const count = await as(
        tx,
        "",
        () =>
          tx.query<{ n: number }>(
            "SELECT beauty.prepare_rebooking_reminders(20,NULL) AS n",
          ),
        "beauty_payment_worker",
      );
      expect(Number(count.rows[0].n)).toBe(0);
    }));
  it("attributes only the caller booking, requires a real owned waiting offer, and never rewrites attribution", () =>
    fixture(async (tx) => {
      const id = await booking(tx, "payment_pending");
      await expect(
        as(tx, "suite-other-customer", () =>
          tx.query("SELECT beauty.record_my_booking_source($1,'qr')", [id]),
        ),
      ).rejects.toThrow();
      await expect(
        as(tx, "suite-customer", () =>
          tx.query(
            "SELECT beauty.record_my_booking_source($1,'waiting_list')",
            [id],
          ),
        ),
      ).rejects.toThrow();
      await as(tx, "suite-customer", () =>
        tx.query("SELECT beauty.record_my_booking_source($1,'qr')", [id]),
      );
      await as(tx, "suite-customer", () =>
        tx.query("SELECT beauty.record_my_booking_source($1,'instagram')", [
          id,
        ]),
      );
      await as(tx, "suite-pro", async () =>
        expect(
          (
            await tx.query<{ channel: string }>(
              "SELECT channel FROM beauty.business_booking_sources WHERE booking_id=$1",
              [id],
            )
          ).rows[0].channel,
        ).toBe("qr"),
      );
      await as(tx, "suite-other-pro", async () =>
        expect(
          (await tx.query("SELECT * FROM beauty.business_booking_sources"))
            .rows,
        ).toHaveLength(0),
      );
    }));
});

describe("manual waiting-list controls", () => {
  it("respects offer duration, rejects another professional and closes only own requests", () =>
    fixture(async (tx) => {
      const request = (
        await as(tx, "suite-other-customer", () =>
          tx.query<{ id: string }>(
            "SELECT beauty.join_waitlist($1,$2,$3,0,1440) AS id",
            [service, day, day],
          ),
        )
      ).rows[0].id;
      await as(tx, "suite-pro", () =>
        tx.query(
          "INSERT INTO beauty.professional_waitlist_settings(professional_id,mode,offer_minutes) VALUES($1,'manual',60)",
          [pro],
        ),
      );
      await expect(
        as(tx, "suite-other-pro", () =>
          tx.query("SELECT beauty.offer_my_waitlist_slot($1,$2)", [
            request,
            at,
          ]),
        ),
      ).rejects.toThrow();
      await as(tx, "suite-pro", () =>
        tx.query("SELECT beauty.offer_my_waitlist_slot($1,$2)", [request, at]),
      );
      expect(
        Number(
          (
            await tx.query<{ minutes: number }>(
              "SELECT extract(epoch FROM(expires_at-now()))/60 AS minutes FROM beauty.waitlist_offers",
            )
          ).rows[0].minutes,
        ),
      ).toBe(60);
      await expect(
        as(tx, "suite-other-pro", () =>
          tx.query("SELECT beauty.close_my_waitlist_request($1)", [request]),
        ),
      ).rejects.toThrow();
      await as(tx, "suite-pro", () =>
        tx.query("SELECT beauty.close_my_waitlist_request($1)", [request]),
      );
      expect(
        (
          await tx.query<{ status: string }>(
            "SELECT status FROM beauty.waitlist_requests WHERE id=$1",
            [request],
          )
        ).rows[0].status,
      ).toBe("expired");
    }));
});

describe("journal booking attribution", () => {
  it("includes booking-linked refund adjustments in retained proceeds and service ranking", () =>
    fixture(async (tx) => {
      const id = await booking(tx, "cancelled");
      await tx.query(
        "SELECT beauty.record_financial_ledger($1,'proceeds_pending','booking',$2,$3,'{}'::jsonb,$4::jsonb)",
        [
          "ops-fixture-earnings",
          id,
          pro,
          JSON.stringify([
            { accountCode: "provider_clearing", amountPence: 2000 },
            { accountCode: "professional_pending", amountPence: -2000 },
          ]),
        ],
      );
      await tx.query(
        "SELECT beauty.record_financial_ledger($1,'refund','refund',$2,$3,$4::jsonb,$5::jsonb)",
        [
          "ops-fixture-refund",
          crypto.randomUUID(),
          pro,
          JSON.stringify({ bookingId: id }),
          JSON.stringify([
            { accountCode: "provider_clearing", amountPence: -500 },
            { accountCode: "professional_pending", amountPence: 500 },
          ]),
        ],
      );
      await as(tx, "suite-pro", async () => {
        const r = await businessReport(
          tx,
          pro,
          new Date().toISOString().slice(0, 10),
          day,
        );
        expect(r.summary.recordedRetainedProceedsPence).toBe(1500);
        expect(r.serviceEarnings[0].recordedProceedsPence).toBe(1500);
      });
    }));
});
