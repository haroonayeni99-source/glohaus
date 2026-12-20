import ICAL from "ical.js";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
export async function run({
  owner,
  trainer,
  student,
  other,
  call,
  api,
  admin,
  ids,
  db,
  hook,
}) {
  const reason = "Testing with fictional data",
    agreement = "academy-draft-1",
    date = (n) => new Date(Date.now() + 86400000 * n).toISOString();
  async function mode(feature, mode = "public") {
    const { revision } = (await call(owner, admin)).settings.find(
      (s) => s.feature === feature,
    );
    await call(owner, admin, { feature, mode, revision, reason });
  }
  await mode("academy");
  await mode("academy-partnerships");
  const cohort = "/api/v1/admin/academies";
  const { id: cohortId } = await call(owner, cohort, {
    action: "create",
    academy: "Training",
    cohort: "Practice",
    reason,
  });
  await call(owner, cohort, {
    action: "state",
    state: "active",
    id: cohortId,
    reason,
  });
  const professionalId = (
    await db.query(
      "SELECT id FROM beauty.professional_profiles WHERE user_id=$1",
      [ids.trainer.id],
    )
  ).rows[0].id;
  await call(owner, cohort, {
    action: "add",
    id: cohortId,
    professionalId,
    reason,
    permissionEvidence: "Test permission",
  });
  await mode("academy-partnerships", "paused");
  await call(owner, cohort, {
    action: "remove",
    id: cohortId,
    professionalId,
    reason,
  });
  console.log("cohort permissions and withdrawal passed");
  const { id: trainerId } = await call(trainer, api, {
    action: "apply",
    kind: "trainer",
    name: "Practice Studio",
    evidence: reason,
    agreement,
  });
  const verify = {
    action: "verify",
    status: "verified",
    id: trainerId,
    verified_until: date(20),
    reason,
    checks: true,
  };
  await call(trainer, api, verify, 403);
  await call(owner, api, verify);
  const draft = {
    action: "save",
    title: "Introduction to braids",
    description: "Mannequin with synthetic hair",
    category: "Braiding",
    qualification: "attendance",
    accreditation: null,
    starts_at: date(5),
    ends_at: date(6),
    venue: "Training studio",
    capacity: 1,
    price_pence: 10000,
    deposit_pence: 2000,
  };
  await call(trainer, api, { ...draft, category: "Injectables" }, 400);
  const { id } = await call(trainer, api, draft);
  assert.equal((await call(student, api)).courses.length, 0);
  await call(owner, api, {
    action: "publish",
    id,
    reason,
    checks: true,
    revision: 1,
  });
  const share_code = (await call(trainer, api)).courses[0].share_code;
  const p = await student.newPage();
  await p.goto("/academy");
  await p
    .getByText(draft.title, { exact: true })
    .first()
    .waitFor({ timeout: 6000 });
  const book = {
    action: "book",
    payment_option: "deposit",
    agreement,
    id,
    share_code,
  };
  await call(student, api, { ...book, payment_option: "klarna" }, 409);
  const { id: seat } = await call(student, api, book);
  await call(other, api, book, 409);
  assert.equal((await call(trainer, api)).bookings[0].payment.feePence, 1500);
  console.log(
    "training application, approval, discovery, enrollment, capacity, commission passed",
  );
  async function receipt(stage, amount, valid = true) {
    const data = JSON.stringify({
      type: "checkout.session.completed",
      livemode: false,
      data: {
        object: {
          metadata: { academy_booking: seat, academy_stage: stage },
          payment_status: "paid",
          payment_intent: "pi_" + stage,
          mode: "payment",
          currency: "gbp",
          amount_total: amount,
          livemode: false,
          id: "cs_" + stage,
        },
      },
    });
    const t = Math.floor(Date.now() / 1000),
      sig = createHmac("sha256", hook)
        .update(t + "." + data)
        .digest("hex");
    const r = await student.request.post("/api/webhooks/academy", {
      data,
      headers: {
        "stripe-signature": "t=" + t + ",v1=" + (valid ? sig : "invalid"),
      },
    });
    assert.equal(r.status(), valid ? 200 : 400);
  }
  await receipt("initial", 2000, false);
  await receipt("initial", 2000);
  await receipt("initial", 2000);
  await mode("academy", "paused");
  await call(student, api + "?owner=1", null, 403);
  assert.equal((await call(owner, api + "?owner=1")).bookings[0].id, seat);
  const bookings = async () =>
    (await call(student, api + "?existing=1")).bookings[0];
  assert.equal((await bookings()).payment.balancePence, 8000);
  await receipt("balance", 8000);
  assert.equal((await bookings()).payment.balancePence, 0);
  await call(student, api, { action: "cancel", id: seat, reason });
  assert.equal((await bookings()).status, "cancelled");
  console.log(
    "local signed webhook, bad signature, duplicate, balance, pause, cancellation passed",
  );
  await mode("apple-calendar");
  await mode("universal-calendar");
  const subscription = "/api/v1/professional/calendar-subscription";
  // Only use the path. Never send a fixture token to a hosted service.
  async function issue() {
    const result = await call(trainer, subscription, { action: "regenerate" });
    const path = new URL(result.url).pathname;
    assert.ok(path.startsWith("/api/calendar/subscription/"));
    return path;
  }
  const first = await issue();
  const initial = await other.request.get(first);
  assert.equal(initial.status(), 200);
  assert.match(initial.headers()["cache-control"], /no-store/);
  const calendar = new ICAL.Component(ICAL.parse(await initial.text()));
  assert.equal(calendar.name, "vcalendar");
  const second = await issue();
  assert.equal((await other.request.get(first)).status(), 404);
  await mode("apple-calendar", "paused");
  await call(trainer, subscription, { action: "regenerate" }, 409);
  await call(trainer, subscription, { action: "revoke" });
  assert.equal((await other.request.get(second)).status(), 404);
  console.log("Calendar feed parsed, rotated and revoked under pause");
  await mode("business-suite");
  for (const section of [
    "protection",
    "sharing",
    "contacts",
    "waiting",
    "finance",
    "analytics",
  ]) {
    await mode("business-" + section);
    const page = await trainer.newPage();
    const response = await page.goto("/professional/business/" + section);
    assert.equal(response.status(), 200);
    const headings = {
      protection: "No-show protection",
      sharing: "Booking links",
      contacts: "Contacts",
      waiting: "Waiting list",
      finance: "Finances",
      analytics: "Analytics",
    };
    await page
      .getByRole("heading", { level: 1, name: headings[section], exact: true })
      .waitFor({ timeout: 10000 });
    await mode("business-" + section, "hidden");
    assert.equal(
      (await trainer.request.get("/professional/business/" + section)).status(),
      404,
    );
    console.log(
      section,
      "rendered for professional then hidden on direct access",
    );
    await page.close();
  }
}
