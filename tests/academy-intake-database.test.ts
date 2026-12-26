import { afterAll, beforeAll, expect, it } from "vitest";
import { applyTestMigrations, createTestDatabase } from "./test-database";
import { enrolAccount, type SqlClient } from "@/modules/accounts/repository";
import {
  readIntake,
  replyToReview,
  submitIntake,
} from "@/modules/academy/trainer-intake";

// Disposable migration fixture only: never submit a ticket or send mail on a live account.
const db = await createTestDatabase();
beforeAll(() => applyTestMigrations(db));
afterAll(() => db.close());
function asUser<T>(
  auth: string,
  work: (tx: SqlClient) => Promise<T>,
  staff = false,
) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)",
      [auth, String(staff)],
    );
    return work(tx);
  });
}
function enrol(authId: string, role: "customer" | "professional") {
  return asUser(authId, (tx) =>
    enrolAccount(
      tx,
      {
        authId,
        email: authId + "@example.test",
        displayName: "Academy fixture",
        secondFactorAge: null,
      },
      role,
    ),
  );
}
it("keeps an organisation review private from submission to closure, including private staff notes and a reply", async () => {
  const pro = await enrol("test-trainer", "professional");
  const other = await enrol("other-pro", "professional");
  const staff = await enrol("support-reviewer", "customer");
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'admin')",
    [staff.id],
  );
  const input = {
    kind: "organisation",
    name: "Training fixture",
    subjects: "Hair styling",
    experience: "Isolated training organisation with multiple educators.",
    qualifications: "Attendance certificate",
    instructors: "Lead and assistant instructors",
  };
  const { receipt, id } = await asUser(pro.authId, (tx) =>
    submitIntake(tx, pro, input, "d".repeat(64)),
  );
  const read = () => asUser(pro.authId, (tx) => readIntake(tx, pro, receipt));
  const review = (status: string, body: string, visible: boolean) =>
    asUser(
      staff.authId,
      (tx) =>
        tx.query("SELECT beauty.admin_support_case_action($1,$2,$3,$4)", [
          id,
          status,
          body,
          visible,
        ]),
      true,
    );
  expect(await read()).toMatchObject({ id, status: "open" });
  await expect(
    asUser(other.authId, (tx) => readIntake(tx, other, receipt)),
  ).rejects.toThrow();
  await expect(
    asUser(other.authId, (tx) =>
      replyToReview(tx, other, receipt, "This must not be delivered."),
    ),
  ).rejects.toThrow();
  await review(
    "awaiting_customer",
    "Please describe instructor responsibilities.",
    true,
  );
  await review("awaiting_customer", "Private staff note", false);
  expect(await read()).toEqual({
    id,
    status: "awaiting_customer",
    reply: "Please describe instructor responsibilities.",
  });
  await asUser(pro.authId, (tx) =>
    replyToReview(
      tx,
      pro,
      receipt,
      "The lead teaches and the assistant demonstrates.",
    ),
  );
  expect(await read()).toMatchObject({
    status: "open",
    reply: "Please describe instructor responsibilities.",
  });
  await review(
    "resolved",
    "Review closed without granting trainer approval.",
    true,
  );
  expect(await read()).toEqual({
    id,
    status: "resolved",
    reply: "Review closed without granting trainer approval.",
  });
  await expect(
    asUser(pro.authId, (tx) =>
      replyToReview(tx, pro, receipt, "Do not reopen closed cases."),
    ),
  ).rejects.toMatchObject({ status: 403 });
});
